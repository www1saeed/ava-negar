package org.avanegar.offlineasr

import com.k2fsa.sherpa.onnx.FeatureConfig
import com.k2fsa.sherpa.onnx.OfflineModelConfig
import com.k2fsa.sherpa.onnx.OfflineNemoEncDecCtcModelConfig
import com.k2fsa.sherpa.onnx.OfflineRecognizer
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig
import com.k2fsa.sherpa.onnx.OfflineWhisperModelConfig
import java.io.File

/**
 * Wraps one sherpa-onnx [OfflineRecognizer]. Loading takes seconds and hundreds of MB, so the
 * recognizer is kept until a different model (or thread count) is requested.
 * Not thread-safe: use it from a single executor thread.
 */
class SherpaEngine(private val modelsRoot: File) {

    private var recognizer: OfflineRecognizer? = null
    private var loadedKey: String? = null

    fun load(spec: ModelSpec, threads: Int) {
        val key = "${spec.id}@$threads"
        if (key == loadedKey && recognizer != null) return
        release()
        require(spec.isComplete(modelsRoot)) { "Model ${spec.id} is not on the device" }

        val tokens = spec.file(modelsRoot, "tokens").absolutePath
        val modelConfig = when (spec.type) {
            ModelSpec.Type.NEMO_CTC -> OfflineModelConfig(
                nemo = OfflineNemoEncDecCtcModelConfig(model = spec.file(modelsRoot, "model").absolutePath),
                tokens = tokens,
                numThreads = threads,
            )
            ModelSpec.Type.WHISPER -> OfflineModelConfig(
                whisper = OfflineWhisperModelConfig(
                    encoder = spec.file(modelsRoot, "encoder").absolutePath,
                    decoder = spec.file(modelsRoot, "decoder").absolutePath,
                    language = spec.language,
                    task = "transcribe",
                ),
                tokens = tokens,
                numThreads = threads,
                modelType = "whisper",
            )
        }
        val config = OfflineRecognizerConfig(
            featConfig = FeatureConfig(sampleRate = WavReader.TARGET_RATE, featureDim = 80),
            modelConfig = modelConfig,
        )
        // assetManager = null → all paths are plain file system paths.
        recognizer = OfflineRecognizer(null, config)
        loadedKey = key
    }

    /**
     * Transcribes 16 kHz mono samples. Audio is cut into chunks because Whisper only sees
     * 30 s per decode and long CTC inputs need a lot of memory.
     * TODO: cut at pauses (sherpa-onnx VAD) instead of fixed lengths, so no word is split.
     */
    fun transcribe(spec: ModelSpec, samples: FloatArray, threads: Int): String {
        load(spec, threads)
        val rec = recognizer ?: error("Recognizer not loaded")
        val chunk = CHUNK_SECONDS * WavReader.TARGET_RATE
        val parts = mutableListOf<String>()
        var start = 0
        while (start < samples.size) {
            val end = minOf(samples.size, start + chunk)
            val stream = rec.createStream()
            try {
                stream.acceptWaveform(samples.copyOfRange(start, end), WavReader.TARGET_RATE)
                rec.decode(stream)
                val text = rec.getResult(stream).text.trim()
                if (text.isNotEmpty()) parts += text
            } finally {
                stream.release()
            }
            start = end
        }
        return parts.joinToString(" ")
    }

    fun release() {
        recognizer?.release()
        recognizer = null
        loadedKey = null
    }

    companion object {
        const val CHUNK_SECONDS = 28
    }
}
