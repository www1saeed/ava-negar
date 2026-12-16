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

/**
 * On-device Persian speech recognition.
 *
 * Audio: 16 kHz, mono, PCM 16-bit (what whisper.cpp and sherpa-onnx expect).
 * Models live in `<filesDir>/models/` – the same place as Capacitor's `Directory.Data/models/`.
 */
@CapacitorPlugin(
    name = "OfflineAsr",
    permissions = [Permission(alias = OfflineAsrPlugin.MICROPHONE, strings = [Manifest.permission.RECORD_AUDIO])],
)
class OfflineAsrPlugin : Plugin() {

    companion object {
        const val MICROPHONE = "microphone"
        const val SAMPLE_RATE_HZ = 16_000
    }

    private val recorder by lazy { Pcm16Recorder(SAMPLE_RATE_HZ, File(context.cacheDir, "recordings")) }

    private fun modelDir(): File = File(context.filesDir, "models").apply { mkdirs() }

    private fun modelFile(call: PluginCall): File? {
        val name = call.getString("fileName")
        if (name.isNullOrBlank() || name.contains('/') || name.contains("..")) {
            call.reject("fileName is missing or invalid")
            return null
        }
        return File(modelDir(), name)
    }

    private fun modelInfo(file: File) = JSObject().apply {
        put("available", file.isFile && file.length() > 0)
        if (file.isFile) {
            put("path", file.absolutePath)
            put("sizeBytes", file.length())
        }
    }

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
        val file = modelFile(call) ?: return
        call.resolve(modelInfo(file))
    }

    @PluginMethod
    fun downloadModel(call: PluginCall) {
        val file = modelFile(call) ?: return
        val url = call.getString("url") ?: return call.reject("url is missing")
        // TODO(#9): download on a background thread (HttpURLConnection or OkHttp):
        //  - write to "$file.part", resume with a Range header after an abort
        //  - emit notifyListeners("downloadProgress", { percent, receivedBytes, totalBytes })
        //  - verify call.getString("sha256") with MessageDigest("SHA-256"), delete on mismatch
        //  - rename .part → file, then call.resolve(modelInfo(file))
        call.unimplemented("downloadModel is not implemented yet ($url → ${file.name})")
    }

    @PluginMethod
    fun importModel(call: PluginCall) {
        val file = modelFile(call) ?: return
        // TODO(#9): copy call.getString("sourcePath") (file path or content:// URI via
        //  context.contentResolver.openInputStream) to `file`, then resolve(modelInfo(file)).
        call.unimplemented("importModel is not implemented yet (${file.name})")
    }

    @PluginMethod
    fun deleteModel(call: PluginCall) {
        val file = modelFile(call) ?: return
        file.delete()
        call.resolve()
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
            call.reject(e.message ?: "Could not start recording", e)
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
            call.reject(e.message ?: "Could not stop recording", e)
        }
    }

    // ---------------------------------------------------------------- inference

    @PluginMethod
    fun transcribe(call: PluginCall) {
        val model = modelFile(call) ?: return
        val audio = call.getString("filePath")?.let(::File) ?: return call.reject("filePath is missing")
        if (!model.isFile) return call.reject("Model not found: ${model.name}", "MODEL_MISSING")
        if (!audio.isFile) return call.reject("Audio file not found: ${audio.path}")
        val language = call.getString("language", "fa")
        // TODO(#8): run on a background thread (bridge.execute { … } or a coroutine):
        //  val ctx = NativeAsr.initContext(model.absolutePath)     // cache it, it is expensive
        //  val samples = WavReader.readMono16k(audio)               // FloatArray in [-1, 1]
        //  val text = NativeAsr.transcribe(ctx, samples, language, threads)
        //  call.resolve(JSObject().put("text", text).put("elapsedMs", elapsed))
        call.unimplemented("Native inference is not implemented yet (model=${model.name}, lang=$language)")
    }

    override fun handleOnDestroy() {
        recorder.release()
        // TODO(#8): NativeAsr.freeContext(ctx)
        super.handleOnDestroy()
    }
}
