package org.avanegar.offlineasr

import android.Manifest
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.io.File
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * On-device Persian speech recognition with sherpa-onnx.
 *
 * Audio: 16 kHz, mono, PCM 16-bit. Models live in `<filesDir>/models/<id>/`
 * (Capacitor: `Directory.Data/models/<id>/`). Only downloadModel touches the network.
 */
@CapacitorPlugin(
    name = "OfflineAsr",
    permissions = [Permission(alias = OfflineAsrPlugin.MICROPHONE, strings = [Manifest.permission.RECORD_AUDIO])],
)
class OfflineAsrPlugin : Plugin() {

    companion object {
        const val MICROPHONE = "microphone"
        const val DEFAULT_THREADS = 2
    }

    private val recorder by lazy { Pcm16Recorder(WavReader.TARGET_RATE, File(context.cacheDir, "recordings")) }
    private val modelsRoot by lazy { File(context.filesDir, "models").apply { mkdirs() } }
    private val engine by lazy { SherpaEngine(modelsRoot) }

    /** Inference and model loading: one thread, so the engine is never used concurrently. */
    private val inference: ExecutorService = Executors.newSingleThreadExecutor { r -> Thread(r, "OfflineAsr-inference") }
    private val io: ExecutorService = Executors.newSingleThreadExecutor { r -> Thread(r, "OfflineAsr-io") }

    private fun spec(call: PluginCall): ModelSpec? = try {
        ModelSpec.from(call.getObject("model"))
    } catch (e: Exception) {
        call.reject(e.message ?: "Invalid model", "INVALID_MODEL")
        null
    }

    private fun modelInfo(spec: ModelSpec) = JSObject().apply {
        val dir = spec.dir(modelsRoot)
        put("available", spec.isComplete(modelsRoot))
        put("path", dir.absolutePath)
        put("sizeBytes", dir.listFiles()?.sumOf { it.length() } ?: 0L)
    }

    private fun PluginCall.fail(e: Throwable, code: String? = null) =
        reject(e.message ?: e.javaClass.simpleName, code, e as? Exception)

    // ---------------------------------------------------------------- permissions

    @PluginMethod
    override fun requestPermissions(call: PluginCall) {
        if (getPermissionState(MICROPHONE) == PermissionState.GRANTED) {
            checkPermissions(call)
        } else {
            requestPermissionForAlias(MICROPHONE, call, "onMicrophonePermission")
        }
    }

    @PermissionCallback
    private fun onMicrophonePermission(call: PluginCall) = checkPermissions(call)

    // ---------------------------------------------------------------- models

    @PluginMethod
    fun getModelInfo(call: PluginCall) {
        val spec = spec(call) ?: return
        call.resolve(modelInfo(spec))
    }

    @PluginMethod
    fun downloadModel(call: PluginCall) {
        val spec = spec(call) ?: return
        io.execute {
            try {
                var lastPercent = -1
                ModelDownloader(modelsRoot).download(spec) { received, total ->
                    val percent = if (total > 0) (received * 100 / total).toInt().coerceIn(0, 100) else 0
                    if (percent != lastPercent) {
                        lastPercent = percent
                        notifyListeners("downloadProgress", JSObject().apply {
                            put("modelId", spec.id)
                            put("percent", percent)
                            put("receivedBytes", received)
                            put("totalBytes", total)
                        })
                    }
                }
                call.resolve(modelInfo(spec))
            } catch (e: Exception) {
                call.fail(e, "DOWNLOAD_FAILED")
            }
        }
    }

    @PluginMethod
    fun importModel(call: PluginCall) {
        val spec = spec(call) ?: return
        // TODO(#9): copy the spec's files from call.getString("sourcePath") (directory or SAF tree
        //  URI via DocumentFile) into spec.dir(modelsRoot), verify sha256, resolve(modelInfo(spec)).
        call.unimplemented("importModel is not implemented yet (${spec.id})")
    }

    @PluginMethod
    fun deleteModel(call: PluginCall) {
        val id = try {
            ModelSpec.requireSafeName(call.getString("modelId") ?: "", "model id")
        } catch (e: Exception) {
            return call.fail(e, "INVALID_MODEL")
        }
        inference.execute {
            engine.release() // the model may be loaded; unload before deleting its files
            File(modelsRoot, id).deleteRecursively()
            call.resolve()
        }
    }

    @PluginMethod
    fun loadModel(call: PluginCall) {
        val spec = spec(call) ?: return
        val threads = call.getInt("threads", DEFAULT_THREADS) ?: DEFAULT_THREADS
        inference.execute {
            try {
                engine.load(spec, threads)
                call.resolve()
            } catch (e: Throwable) {
                call.fail(e, "MODEL_LOAD_FAILED")
            }
        }
    }

    // ---------------------------------------------------------------- recording

    @PluginMethod
    fun startRecording(call: PluginCall) {
        if (getPermissionState(MICROPHONE) != PermissionState.GRANTED) {
            return call.reject("Microphone permission not granted", "PERMISSION_DENIED")
        }
        try {
            recorder.start()
            call.resolve()
        } catch (e: Exception) {
            call.fail(e, "RECORDING_FAILED")
        }
    }

    @PluginMethod
    fun stopRecording(call: PluginCall) {
        try {
            val result = recorder.stop()
            call.resolve(JSObject().apply {
                put("filePath", result.file.absolutePath)
                put("durationMs", result.durationMs)
            })
        } catch (e: Exception) {
            call.fail(e, "RECORDING_FAILED")
        }
    }

    // ---------------------------------------------------------------- inference

    @PluginMethod
    fun transcribe(call: PluginCall) {
        val spec = spec(call) ?: return
        val audio = call.getString("filePath")?.let(::File) ?: return call.reject("filePath is missing")
        val threads = call.getInt("threads", DEFAULT_THREADS) ?: DEFAULT_THREADS
        if (!spec.isComplete(modelsRoot)) return call.reject("Model ${spec.id} is not on the device", "MODEL_MISSING")
        if (!audio.isFile) return call.reject("Audio file not found: ${audio.path}", "AUDIO_MISSING")

        inference.execute {
            try {
                val samples = WavReader.readMono16k(audio)
                engine.load(spec, threads) // no-op when already loaded
                val started = System.nanoTime()
                val text = engine.transcribe(spec, samples, threads)
                call.resolve(JSObject().apply {
                    put("text", text)
                    put("elapsedMs", (System.nanoTime() - started) / 1_000_000)
                    put("audioMs", samples.size * 1000L / WavReader.TARGET_RATE)
                })
            } catch (e: Throwable) {
                // Throwable: native load failures surface as UnsatisfiedLinkError / OutOfMemoryError.
                call.fail(e, "TRANSCRIBE_FAILED")
            }
        }
    }

    override fun handleOnDestroy() {
        recorder.release()
        io.shutdownNow()
        inference.execute { engine.release() }
        inference.shutdown()
        super.handleOnDestroy()
    }
}
