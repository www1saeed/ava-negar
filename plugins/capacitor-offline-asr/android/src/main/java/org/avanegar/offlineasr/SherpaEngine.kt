package org.avanegar.offlineasr

import com.k2fsa.sherpa.onnx.FeatureConfig
import com.k2fsa.sherpa.onnx.OfflineModelConfig
import com.k2fsa.sherpa.onnx.OfflineNemoEncDecCtcModelConfig
import com.k2fsa.sherpa.onnx.OfflineRecognizer
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig
import com.k2fsa.sherpa.onnx.OfflineTransducerModelConfig
import com.k2fsa.sherpa.onnx.OfflineWhisperModelConfig
import java.io.File
import java.util.concurrent.CancellationException
import kotlin.math.roundToInt

/**
 * Wraps one sherpa-onnx [OfflineRecognizer]. Loading takes seconds and hundreds of MB, so the
 * recognizer is kept until a different model (or thread count) is requested.
 * Not thread-safe: use it from a single executor thread.
 */
class SherpaEngine(private val modelsRoot: File) {

    private var recognizer: OfflineRecognizer? = null
    private var loadedKey: String? = null

    fun load(spec: ModelSpec, threads: Int) {
        // The same model with other hotwords needs a new recognizer.
        val usesHotwords = spec.usesHotwords(modelsRoot)
        val hotwordsKey = if (usesHotwords) "${spec.hotwordsScore}|${spec.hotwords.joinToString("\n")}" else ""
        val key = "${spec.id}@$threads#$hotwordsKey"
        if (key == loadedKey && recognizer != null) return
        release()
        require(spec.isComplete(modelsRoot)) { "Model ${spec.id} is not on the device" }

        // sherpa-onnx reads hotwords from a file while the recognizer is built. The file lives only
        // that long: the user's terms must not stay on disk after the list is cleared or the model
        // deleted. A file left by a killed process is removed here too.
        modelsRoot.listFiles { f -> f.name.startsWith(HOTWORDS_PREFIX) }?.forEach { it.delete() }
        val hotwordsFile = if (usesHotwords) {
            // Next to the model folders, not inside: the folder's size tells which files are there.
            File.createTempFile(HOTWORDS_PREFIX, ".txt", modelsRoot).apply {
                writeText(spec.hotwords.joinToString("\n", postfix = "\n"), Charsets.UTF_8)
            }
        } else {
            null
        }
        try {
            build(spec, threads, hotwordsFile)
        } finally {
            hotwordsFile?.delete()
        }
        loadedKey = key
    }

    private fun build(spec: ModelSpec, threads: Int, hotwordsFile: File?) {

        val tokens = spec.file(modelsRoot, "tokens").absolutePath
        val modelConfig = when (spec.type) {
            ModelSpec.Type.NEMO_CTC -> OfflineModelConfig(
                nemo = OfflineNemoEncDecCtcModelConfig(model = spec.file(modelsRoot, "model").absolutePath),
                tokens = tokens,
                numThreads = threads,
            )
            ModelSpec.Type.NEMO_TRANSDUCER -> OfflineModelConfig(
                transducer = OfflineTransducerModelConfig(
                    encoder = spec.file(modelsRoot, "encoder").absolutePath,
                    decoder = spec.file(modelsRoot, "decoder").absolutePath,
                    joiner = spec.file(modelsRoot, "joiner").absolutePath,
                ),
                tokens = tokens,
                numThreads = threads,
                modelType = "nemo_transducer",
                modelingUnit = if (hotwordsFile != null) "bpe" else "",
                bpeVocab = if (hotwordsFile != null) spec.file(modelsRoot, "bpeVocab").absolutePath else "",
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
            featConfig = FeatureConfig(sampleRate = AudioDecoder.TARGET_RATE, featureDim = 80),
            modelConfig = modelConfig,
        ).apply {
            if (hotwordsFile != null) {
                // Hotwords need beam search; greedy search ignores them.
                decodingMethod = "modified_beam_search"
                maxActivePaths = 4
                this.hotwordsFile = hotwordsFile.absolutePath
                hotwordsScore = spec.hotwordsScore
            }
        }
        // assetManager = null → all paths are plain file system paths.
        recognizer = OfflineRecognizer(null, config)
    }

    /** [times]: where each of the [tokens] begins, in ms from the start of the audio; empty for Whisper. */
    class Piece(val text: String, val tokens: List<String>, val times: List<Int>)

    class Result(val pieces: List<Piece>, val audioSamples: Long) {
        val text get() = pieces.joinToString(" ") { it.text }

        /** Each piece starts a word. */
        val tokens get() = pieces.flatMap { p -> p.tokens.mapIndexed { i, t -> if (i == 0) " $t" else t } }
        val times get() = pieces.flatMap { it.times }
    }

    /**
     * Transcribes a stream of 16 kHz mono samples. [feed] pushes the samples into the given
     * sink (e.g. `AudioDecoder.decode(...)`) and returns how many it delivered.
     *
     * Samples are collected into one window of [CHUNK_SECONDS]; when it is full, it is cut at the
     * end of a sentence ([PauseSplitter]) and the rest starts the next piece. Memory stays at one
     * window however long the audio is. [onPiece] gets each piece and the samples so far. Whisper only sees 30 s per decode anyway, and long CTC
     * inputs would need a lot of memory.
     */
    fun transcribeStream(
        spec: ModelSpec,
        threads: Int,
        isCancelled: () -> Boolean = { false },
        onPiece: (piece: Piece, samples: Long) -> Unit = { _, _ -> },
        feed: (SampleSink) -> Long,
    ): Result {
        load(spec, threads)
        val rec = recognizer ?: error("Recognizer not loaded")
        val window = FloatArray(CHUNK_SECONDS * AudioDecoder.TARGET_RATE)
        var filled = 0
        val parts = mutableListOf<Piece>()
        var converted = 0L

        /** Recognizes the first [n] samples of the window and keeps the rest for the next piece. */
        fun decodePiece(n: Int) {
            if (n <= 0) return
            if (isCancelled()) throw CancellationException("Cancelled")
            val stream = rec.createStream()
            try {
                stream.acceptWaveform(window.copyOf(n).also(LevelRaiser::raise), AudioDecoder.TARGET_RATE)
                rec.decode(stream)
                val result = rec.getResult(stream)
                val times = result.timestamps
                val startMs = converted * 1000f / AudioDecoder.TARGET_RATE
                val piece = Piece(
                    result.text.trim(),
                    if (times.isEmpty()) emptyList() else result.tokens.toList(),
                    times.map { (startMs + it * 1000).roundToInt() },
                )
                if (piece.text.isNotEmpty()) parts.add(piece)
                converted += n
                onPiece(piece, converted)
            } finally {
                stream.release()
            }
            System.arraycopy(window, n, window, 0, filled - n)
            filled -= n
        }

        // A full window is cut at the end of a sentence (PauseSplitter); the rest starts the next.
        val total = feed(SampleSink { samples, count ->
            var offset = 0
            while (offset < count) {
                val n = minOf(count - offset, window.size - filled)
                System.arraycopy(samples, offset, window, filled, n)
                filled += n
                offset += n
                if (filled == window.size) {
                    decodePiece(PauseSplitter.findSentenceEnd(window, filled, AudioDecoder.TARGET_RATE))
                }
            }
        })
        decodePiece(filled)
        return Result(parts, total)
    }

    fun release() {
        recognizer?.release()
        recognizer = null
        loadedKey = null
    }

    companion object {
        const val CHUNK_SECONDS = 28
        private const val HOTWORDS_PREFIX = ".hotwords-"
    }
}
