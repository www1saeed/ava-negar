package org.avanegar.offlineasr

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.media.MediaCodec
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import android.system.ErrnoException
import android.system.OsConstants
import androidx.activity.result.ActivityResult
import androidx.core.content.IntentCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.util.concurrent.CancellationException
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * On-device Persian speech recognition with sherpa-onnx.
 *
 * Audio: 16 kHz, mono, PCM 16-bit. Models live in `<filesDir>/models/<id>/`
 * (Capacitor: `Directory.Data/models/<id>/`). Only downloadModel touches the network;
 * importModel installs the same files from a local folder, fully offline.
 */
@CapacitorPlugin(
    name = "OfflineAsr",
    permissions = [
        Permission(alias = OfflineAsrPlugin.MICROPHONE, strings = [Manifest.permission.RECORD_AUDIO]),
        Permission(alias = OfflineAsrPlugin.NOTIFICATIONS, strings = [Manifest.permission.POST_NOTIFICATIONS]),
    ],
)
class OfflineAsrPlugin : Plugin() {

    companion object {
        const val MICROPHONE = "microphone"
        const val NOTIFICATIONS = "notifications"
        const val DEFAULT_THREADS = 2

        /** Provided by another app. An authority can start with a user: `0@org.example.provider`. */
        internal fun isForeign(scheme: String?, authority: String?, ownPackage: String): Boolean {
            val provider = authority?.substringAfterLast('@') ?: return false
            return scheme == "content" && provider != ownPackage && !provider.startsWith("$ownPackage.")
        }
    }

    private val recordings by lazy { File(context.cacheDir, "recordings") }

    /** Recordings that are text now, kept while the page shows it, to listen to single words. */
    private val heard by lazy { File(context.cacheDir, "heard") }
    private val recorder by lazy {
        Pcm16Recorder(
            AudioDecoder.TARGET_RATE,
            recordings,
            onLevel = { rms -> notifyListeners("recordingLevel", JSObject().apply { put("rms", rms) }) },
            onInterrupted = { notifyListeners("recordingInterrupted", JSObject()) },
        )
    }
    private val modelsRoot by lazy { File(context.filesDir, "models").apply { mkdirs() } }
    private val engine by lazy { SherpaEngine(modelsRoot) }

    /** Inference and model loading: one thread, so the engine is never used concurrently. */
    private val inference: ExecutorService = Executors.newSingleThreadExecutor { r -> Thread(r, "OfflineAsr-inference") }
    private val io: ExecutorService = Executors.newSingleThreadExecutor { r -> Thread(r, "OfflineAsr-io") }

    /** Downloads that have not ended yet (also those waiting for the io thread), by model id. */
    private val downloads = ConcurrentHashMap<String, ModelDownloader>()

    private fun spec(call: PluginCall): ModelSpec? = try {
        ModelSpec.from(call.getObject("model"))
    } catch (e: Exception) {
        call.reject(e.message ?: "Invalid model", "INVALID_MODEL")
        null
    }

    private fun modelInfo(spec: ModelSpec) = JSObject().apply {
        val dir = spec.dir(modelsRoot)
        put("available", spec.isComplete(modelsRoot))
        put("optionalComplete", spec.optionalComplete(modelsRoot))
        put("path", dir.absolutePath)
        put("sizeBytes", dir.listFiles()?.sumOf { it.length() } ?: 0L)
    }

    /** Sends "downloadProgress" events (also used for imports), at most once per percent. */
    private fun progressNotifier(spec: ModelSpec): ModelDownloader.Progress {
        var lastPercent = -1
        return ModelDownloader.Progress { received, total ->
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
    }

    private fun PluginCall.fail(e: Throwable, code: String? = null) =
        reject(e.message ?: e.javaClass.simpleName, code, e as? Exception)

    // ---------------------------------------------------------------- permissions

    @PluginMethod
    override fun requestPermissions(call: PluginCall) {
        if (getPermissionState(MICROPHONE) == PermissionState.GRANTED) {
            checkPermissions(call)
        } else {
            // Together with the microphone, so it is asked once: the notification of a recording has
            // a stop button, but the recording does not depend on it.
            val aliases =
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) arrayOf(MICROPHONE, NOTIFICATIONS)
                else arrayOf(MICROPHONE)
            requestPermissionForAliases(aliases, call, "onMicrophonePermission")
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
        val downloader = ModelDownloader(modelsRoot)
        // One download per model: a second one would queue behind it, and a cancel could not tell
        // them apart.
        if (downloads.putIfAbsent(spec.id, downloader) != null) {
            call.reject("A download of ${spec.id} is already running", "DOWNLOAD_RUNNING")
            return
        }
        io.execute {
            try {
                downloader.download(spec, progressNotifier(spec))
                call.resolve(modelInfo(spec))
            } catch (e: Exception) {
                if (downloader.isCancelled) {
                    // Partial files would only take space: an incomplete model goes entirely.
                    if (!spec.isComplete(modelsRoot)) spec.dir(modelsRoot).deleteRecursively()
                    call.fail(e, "CANCELLED")
                } else if (isStorageFull(e)) {
                    val mb = spec.files.sumOf { it.sizeBytes ?: 0L } / 1_000_000
                    call.reject("NO_SPACE: $mb MB", "DOWNLOAD_FAILED", e)
                } else {
                    call.fail(e, "DOWNLOAD_FAILED")
                }
            } finally {
                downloads.remove(spec.id, downloader)
            }
        }
    }

    @PluginMethod
    fun cancelDownload(call: PluginCall) {
        downloads[call.getString("modelId") ?: ""]?.cancel()
        call.resolve()
    }

    @PluginMethod
    fun importModel(call: PluginCall) {
        val spec = spec(call) ?: return
        val sourcePath = call.getString("sourcePath")
        if (sourcePath.isNullOrBlank()) {
            // No folder given: let the user pick one. The result comes back in onModelFolderPicked.
            try {
                startActivityForResult(call, Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), "onModelFolderPicked")
            } catch (e: Exception) {
                call.fail(e, "PICK_FAILED")
            }
            return
        }
        val importer = ModelImporter(context, modelsRoot)
        val source = if (sourcePath.startsWith("content://")) {
            importer.treeSource(Uri.parse(sourcePath))
        } else {
            importer.directorySource(File(sourcePath))
        }
        runImport(call, spec, importer, source)
    }

    @ActivityCallback
    private fun onModelFolderPicked(call: PluginCall, result: ActivityResult) {
        val spec = spec(call) ?: return
        val tree = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || tree == null) {
            call.resolve(modelInfo(spec).apply { put("cancelled", true) })
            return
        }
        val importer = ModelImporter(context, modelsRoot)
        val source = try {
            importer.treeSource(tree)
        } catch (e: Exception) {
            return call.fail(e, "IMPORT_FAILED")
        }
        runImport(call, spec, importer, source)
    }

    private fun runImport(call: PluginCall, spec: ModelSpec, importer: ModelImporter, source: ModelImporter.Source) {
        io.execute {
            try {
                importer.import(spec, source, progressNotifier(spec))
                call.resolve(modelInfo(spec).apply { put("cancelled", false) })
            } catch (e: Exception) {
                val msg = e.message ?: ""
                val code = when {
                    msg.startsWith("MISSING_FILES") -> "MISSING_FILES"
                    msg.startsWith("CHECKSUM_MISMATCH") -> "CHECKSUM_MISMATCH"
                    else -> "IMPORT_FAILED"
                }
                call.fail(e, code)
            }
        }
    }

    @PluginMethod
    fun deleteModel(call: PluginCall) {
        val id = try {
            ModelSpec.requireSafeName(call.getString("modelId") ?: "", "model id")
        } catch (e: Exception) {
            return call.fail(e, "INVALID_MODEL")
        }
        // A running download (e.g. the hotwords vocabulary in the background) stops first, and the
        // folder goes on the io thread behind it, so the download cannot write into it again.
        downloads[id]?.cancel()
        inference.execute {
            engine.release() // the model may be loaded; unload before deleting its files
            io.execute {
                File(modelsRoot, id).deleteRecursively()
                call.resolve()
            }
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
            recorder.start(keep = call.getArray("keep")?.toList<String>().orEmpty().map(::File))
            RecordingService.start(context) {
                // The microphone goes off at once, even if the page is frozen. The event is the same
                // as for a lost microphone: the app then fetches the recording and converts it.
                recorder.finish()
                notifyListeners("recordingInterrupted", JSObject())
            }
            call.resolve()
        } catch (e: Exception) {
            call.fail(e, "MIC_UNAVAILABLE")
        }
    }

    /** What an earlier run of the app left behind; empty while recording. */
    @PluginMethod
    fun getRecordings(call: PluginCall) {
        io.execute {
            try {
                // Asked once by a page that starts: what an earlier one kept for listening is over.
                heard.deleteRecursively()
                val found = if (recorder.isRecording) emptyList() else Pcm16Recorder.leftovers(recordings, AudioDecoder.TARGET_RATE)
                call.resolve(JSObject().apply { put("recordings", JSArray(found.map(::recording))) })
            } catch (e: Exception) {
                call.fail(e)
            }
        }
    }

    private fun recording(result: Pcm16Recorder.Result) = JSObject().apply {
        put("filePath", result.file.absolutePath)
        put("durationMs", result.durationMs)
        put("interrupted", result.interrupted)
    }

    @PluginMethod
    fun deleteRecording(call: PluginCall) {
        call.getString("filePath")?.let(::ownRecording)?.delete()
        call.resolve()
    }

    /** The file at [path] if it is a recording of this app, else null: nothing else may be deleted. */
    private fun ownRecording(path: String): File? =
        File(path).takeIf { it.parentFile?.canonicalFile in listOf(recordings.canonicalFile, heard.canonicalFile) }

    @PluginMethod
    fun keepRecording(call: PluginCall) {
        val file = call.getString("filePath")?.let(::ownRecording) ?: return call.reject("Not a recording of this app")
        heard.mkdirs()
        val kept = File(heard, file.name)
        if (!file.renameTo(kept)) return call.reject("The recording could not be kept")
        call.resolve(JSObject().apply { put("filePath", kept.absolutePath) })
    }

    @PluginMethod
    fun discardRecording(call: PluginCall) {
        RecordingService.stop(context)
        recorder.release()
        call.resolve()
    }

    @PluginMethod
    fun stopRecording(call: PluginCall) {
        RecordingService.stop(context)
        try {
            call.resolve(recording(recorder.stop()))
        } catch (e: Exception) {
            call.fail(e, "RECORDING_FAILED")
        }
    }

    // ---------------------------------------------------------------- inference

    /** For the running conversion; each one gets its own, so a late cancel cannot hit the next. */
    @Volatile private var cancelled = AtomicBoolean()

    @PluginMethod
    fun cancelTranscription(call: PluginCall) {
        cancelled.set(true)
        call.resolve()
    }

    @PluginMethod
    fun transcribe(call: PluginCall) {
        val spec = spec(call) ?: return
        val source = call.getString("filePath")?.takeIf { it.isNotBlank() } ?: return call.reject("filePath is missing")
        val threads = call.getInt("threads", DEFAULT_THREADS) ?: DEFAULT_THREADS
        if (!spec.isComplete(modelsRoot)) return call.reject("Model ${spec.id} is not on the device", "MODEL_MISSING")
        val isUri = source.startsWith("content://") || source.startsWith("file://")
        if (!isUri && !File(source).isFile) return call.reject("Audio file not found: $source", "AUDIO_MISSING")

        val cancelled = AtomicBoolean().also { cancelled = it }
        inference.execute {
            try {
                engine.load(spec, threads) // no-op when already loaded
            } catch (e: Throwable) {
                // Throwable: native load failures surface as UnsatisfiedLinkError / OutOfMemoryError.
                return@execute call.fail(e, if (e is OutOfMemoryError) "OUT_OF_MEMORY" else "MODEL_LOAD_FAILED")
            }
            try {
                val started = System.nanoTime()
                // Decoding and inference are interleaved window by window (bounded memory).
                var totalMs: Long? = null
                val result = engine.transcribeStream(
                    spec,
                    threads,
                    isCancelled = cancelled::get,
                    onPiece = { piece, samples ->
                        notifyListeners("transcriptionProgress", JSObject().apply {
                            put("text", piece.text)
                            put("tokens", JSArray(piece.tokens))
                            put("times", JSArray(piece.times))
                            put("audioMs", samples * 1000 / AudioDecoder.TARGET_RATE)
                            totalMs?.let { put("totalMs", it) }
                        })
                    },
                ) { sink -> AudioDecoder.decode(context, source, { totalMs = it }, sink) }
                if (result.audioSamples == 0L) return@execute call.reject("The audio file contains no sound", "AUDIO_EMPTY")
                // The app deletes its own recording once the text has arrived (deleteRecording).
                call.resolve(JSObject().apply {
                    put("text", result.text)
                    put("tokens", JSArray(result.tokens))
                    put("times", JSArray(result.times))
                    put("elapsedMs", (System.nanoTime() - started) / 1_000_000)
                    put("audioMs", result.audioSamples * 1000L / AudioDecoder.TARGET_RATE)
                })
            } catch (e: Throwable) {
                call.fail(e, transcribeErrorCode(e))
            }
        }
    }

    private fun isStorageFull(e: Throwable): Boolean =
        generateSequence(e) { it.cause }.any { it is ErrnoException && it.errno == OsConstants.ENOSPC }

    private fun transcribeErrorCode(e: Throwable) = when (e) {
        is CancellationException -> "CANCELLED"
        is AudioDecoder.TooLongException -> "AUDIO_TOO_LONG"
        // Moved or deleted since it was picked, or a cloud file while offline.
        is FileNotFoundException, is SecurityException -> "AUDIO_MISSING"
        // Another app took the decoder: the file is fine and a second attempt may work.
        is MediaCodec.CodecException -> when (e.errorCode) {
            MediaCodec.CodecException.ERROR_INSUFFICIENT_RESOURCE, MediaCodec.CodecException.ERROR_RECLAIMED -> "TRANSCRIBE_FAILED"
            else -> "AUDIO_UNSUPPORTED"
        }
        // Damaged and foreign files: MediaExtractor throws IOException.
        is IllegalArgumentException, is IOException -> "AUDIO_UNSUPPORTED"
        is OutOfMemoryError -> "OUT_OF_MEMORY"
        else -> "TRANSCRIBE_FAILED"
    }

    // ---------------------------------------------------------------- file picker

    @PluginMethod
    fun pickAudioFile(call: PluginCall) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "audio/*"
        }
        try {
            startActivityForResult(call, intent, "onAudioFilePicked")
        } catch (e: Exception) {
            // e.g. ActivityNotFoundException on devices without a document provider.
            call.fail(e, "PICK_FAILED")
        }
    }

    @ActivityCallback
    private fun onAudioFilePicked(call: PluginCall, result: ActivityResult) {
        // Every path must settle the call, or the JS promise (and the picker UI) never ends.
        try {
            val uri = result.data?.data
            if (result.resultCode != Activity.RESULT_OK || uri == null) {
                call.resolve(JSObject().apply { put("cancelled", true) })
                return
            }
            call.resolve(describe(uri))
        } catch (e: Exception) {
            call.fail(e, "PICK_FAILED")
        }
    }

    /** An audio file for JavaScript, as `pickAudioFile` returns it. */
    private fun describe(uri: Uri): JSObject {
        val response = JSObject().apply {
            put("cancelled", false)
            put("uri", uri.toString())
        }
        // Name, type and size are optional: a provider error (file removed meanwhile, cloud
        // provider offline, …) must not fail the pick. transcribe() reports unreadable files.
        runCatching { context.contentResolver.getType(uri) }.getOrNull()?.let { response.put("mimeType", it) }
        runCatching {
            context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)
                ?.use { c ->
                    if (c.moveToFirst()) {
                        val name = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                        val size = c.getColumnIndex(OpenableColumns.SIZE)
                        if (name >= 0 && !c.isNull(name)) response.put("name", c.getString(name))
                        if (size >= 0 && !c.isNull(size)) response.put("sizeBytes", c.getLong(size))
                    }
                }
        }
        return response
    }

    // ---------------------------------------------------------------- shared audio

    /** Shared from another app, not fetched yet. Read access lasts as long as this app's task. */
    private val shared = ArrayDeque<Uri>()

    override fun load() {
        receive(activity.intent)
    }

    override fun handleOnNewIntent(intent: Intent) {
        super.handleOnNewIntent(intent)
        if (receive(intent)) notifyListeners("audioShared", JSObject())
    }

    private fun receive(intent: Intent?): Boolean {
        if (intent?.action != Intent.ACTION_SEND) return false
        // Reopened from the list of recent apps: that audio has been handled, its access has ended.
        if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return false
        // Extras of another app can be damaged.
        val uri = runCatching { IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java) }.getOrNull()
        // Once only, also when Android creates the activity again.
        intent.action = Intent.ACTION_MAIN
        intent.removeExtra(Intent.EXTRA_STREAM)
        // Any app can send this: only what another app provides, never a path into this app's files.
        if (uri == null || !isForeign(uri.scheme, uri.authority, context.packageName)) return false
        synchronized(shared) { shared.addLast(uri) }
        return true
    }

    @PluginMethod
    fun takeSharedAudio(call: PluginCall) {
        val uri = synchronized(shared) { shared.removeFirstOrNull() }
        if (uri == null) return call.resolve(JSObject().apply { put("cancelled", true) })
        // Asking the other app for the name can take a while, and `io` may be busy with a download.
        Thread({ call.resolve(describe(uri)) }, "OfflineAsr-shared").start()
    }

    override fun handleOnDestroy() {
        RecordingService.stop(context)
        // Not deleted: it is offered at the next start (getRecordings).
        if (recorder.isRecording) runCatching { recorder.stop() }
        heard.deleteRecursively()
        io.shutdownNow()
        inference.execute { engine.release() }
        inference.shutdown()
        super.handleOnDestroy()
    }
}
