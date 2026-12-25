package org.avanegar.offlineasr

import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import java.io.FileInputStream
import java.nio.ByteOrder

/** Receives decoded 16 kHz mono samples in [-1, 1]; `samples` is reused after the call returns. */
fun interface SampleSink {
    fun accept(samples: FloatArray, count: Int)
}

/**
 * Decodes any audio file Android can read (WAV, M4A/AAC, MP3, OGG/Opus, FLAC, AMR, …) into a
 * stream of 16 kHz mono float samples. Accepts absolute paths and `content://` / `file://` URIs.
 *
 * ADPCM WAV files (old dictaphones), which MediaCodec cannot read, go through [AdpcmWav]. Every
 * other source – including our own WAV recordings – goes through MediaExtractor + MediaCodec;
 * the [MAX_SECONDS] limit applies to both. Nothing is buffered beyond one codec output
 * buffer: the caller consumes the samples as they come (see [SherpaEngine.transcribeStream]).
 */
object AudioDecoder {
    const val TARGET_RATE = 16_000
    // Streamed in pieces, so memory does not grow with the length; only the time does.
    const val MAX_SECONDS = 6 * 60 * 60
    private const val MAX_SAMPLES = MAX_SECONDS.toLong() * TARGET_RATE
    private const val TIMEOUT_US = 10_000L

    /** Streams the audio into [sink] ([onDuration]: its length in ms, if the header has it); returns the number of 16 kHz samples delivered. */
    fun decode(context: Context, source: String, onDuration: (Long) -> Unit = {}, sink: SampleSink): Long {
        val isUri = source.startsWith("content://") || source.startsWith("file://")
        // ADPCM WAV (old dictaphones): MediaCodec has no decoder for it, ours streams it.
        val open = {
            if (isUri) {
                context.contentResolver.openInputStream(Uri.parse(source)) ?: throw IllegalArgumentException("Cannot open $source")
            } else {
                FileInputStream(source)
            }
        }
        // A file that is gone or no longer allowed fails here with its own exception; the readers
        // below would hide it.
        open().close()
        if (AdpcmWav.isAdpcm(open)) return AdpcmWav.decode(open, sink, MAX_SAMPLES) { tooLong() }
        val extractor = MediaExtractor()
        try {
            if (isUri) extractor.setDataSource(context, Uri.parse(source), null) else extractor.setDataSource(source)
            val track = (0 until extractor.trackCount).firstOrNull {
                extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
            } ?: throw IllegalArgumentException("The file contains no audio track")
            extractor.selectTrack(track)
            val format = extractor.getTrackFormat(track)
            // Early rejection from the container header; the sample count below is the hard limit.
            if (format.containsKey(MediaFormat.KEY_DURATION)) {
                val seconds = format.getLong(MediaFormat.KEY_DURATION) / 1_000_000
                if (seconds > MAX_SECONDS) throw tooLong(seconds)
                onDuration(format.getLong(MediaFormat.KEY_DURATION) / 1000)
            }
            return decodeTrack(extractor, format, sink)
        } finally {
            extractor.release()
        }
    }

    /** The message names the limit; the app reads it from there. */
    class TooLongException(message: String) : IllegalArgumentException(message)

    private fun tooLong(seconds: Long? = null) = TooLongException(
        (seconds?.let { "Audio is ${it / 60} min long" } ?: "Audio is too long") + "; the limit is ${MAX_SECONDS / 60} min",
    )

    private fun decodeTrack(extractor: MediaExtractor, format: MediaFormat, sink: SampleSink): Long {
        val mime = format.getString(MediaFormat.KEY_MIME) ?: throw IllegalArgumentException("Unknown audio format")
        val codec = MediaCodec.createDecoderByType(mime)
        val resampled = FloatArrayBuilder(TARGET_RATE)
        var delivered = 0L
        try {
            codec.configure(format, null, null, 0)
            codec.start()

            var channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
            var encoding = AudioFormat.ENCODING_PCM_16BIT
            var resampler = LinearResampler(format.getInteger(MediaFormat.KEY_SAMPLE_RATE), TARGET_RATE)
            var mono = FloatArray(0)
            val info = MediaCodec.BufferInfo()
            var inputDone = false
            var outputDone = false

            while (!outputDone) {
                if (!inputDone) {
                    val inIndex = codec.dequeueInputBuffer(TIMEOUT_US)
                    if (inIndex >= 0) {
                        val buf = codec.getInputBuffer(inIndex) ?: error("No input buffer")
                        val size = extractor.readSampleData(buf, 0)
                        if (size < 0) {
                            codec.queueInputBuffer(inIndex, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                            inputDone = true
                        } else {
                            codec.queueInputBuffer(inIndex, 0, size, extractor.sampleTime, 0)
                            extractor.advance()
                        }
                    }
                }

                val outIndex = codec.dequeueOutputBuffer(info, TIMEOUT_US)
                when {
                    outIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
                        val f = codec.outputFormat
                        channels = f.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                        if (f.containsKey(MediaFormat.KEY_PCM_ENCODING)) encoding = f.getInteger(MediaFormat.KEY_PCM_ENCODING)
                        val rate = f.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                        if (rate != resampler.from) resampler = LinearResampler(rate, TARGET_RATE)
                    }
                    outIndex >= 0 -> {
                        if (info.size > 0) {
                            val buf = codec.getOutputBuffer(outIndex) ?: error("No output buffer")
                            buf.order(ByteOrder.nativeOrder())
                            buf.position(info.offset)
                            buf.limit(info.offset + info.size)
                            val bytesPerSample = when (encoding) {
                                AudioFormat.ENCODING_PCM_FLOAT -> 4
                                AudioFormat.ENCODING_PCM_16BIT -> 2
                                else -> throw IllegalArgumentException("Unsupported PCM encoding $encoding")
                            }
                            val frames = info.size / bytesPerSample / channels
                            if (mono.size < frames) mono = FloatArray(frames)
                            for (f in 0 until frames) {
                                var sum = 0f
                                for (c in 0 until channels) {
                                    sum += if (bytesPerSample == 4) buf.float else buf.short / 32768f
                                }
                                mono[f] = sum / channels
                            }
                            resampled.clear()
                            resampler.process(mono, frames, resampled)
                            delivered += resampled.size
                            if (delivered > MAX_SAMPLES) throw tooLong()
                            if (resampled.size > 0) sink.accept(resampled.buffer, resampled.size)
                        }
                        codec.releaseOutputBuffer(outIndex, false)
                        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) outputDone = true
                    }
                    // INFO_TRY_AGAIN_LATER: loop again.
                }
            }
            codec.stop()
        } finally {
            codec.release()
        }
        return delivered
    }
}

/** Reusable growable float buffer (avoids boxing in MutableList<Float>). */
class FloatArrayBuilder(initialCapacity: Int = 16_000) {
    var buffer = FloatArray(initialCapacity)
        private set
    var size = 0
        private set

    fun add(v: Float) {
        if (size == buffer.size) buffer = buffer.copyOf(buffer.size * 2)
        buffer[size++] = v
    }

    fun clear() {
        size = 0
    }
}

/**
 * Streaming linear resampler: feed chunks in order, outputs go to [FloatArrayBuilder].
 * Position `x` is in input-sample coordinates over the whole stream; `prev` is the last
 * sample of the previous chunk, so interpolation across chunk borders is seamless.
 */
class LinearResampler(val from: Int, private val to: Int) {
    private val step = from.toDouble() / to
    private var x = 0.0
    private var consumed = 0L
    private var prev = 0f

    fun process(input: FloatArray, n: Int, out: FloatArrayBuilder) {
        if (n <= 0) return
        if (from == to) {
            for (i in 0 until n) out.add(input[i])
            return
        }
        val end = consumed + n
        while (true) {
            val i0 = x.toLong()
            if (i0 + 1 >= end) break
            val s0 = if (i0 < consumed) prev else input[(i0 - consumed).toInt()]
            val s1 = input[(i0 + 1 - consumed).toInt()]
            val t = (x - i0).toFloat()
            out.add(s0 + (s1 - s0) * t)
            x += step
        }
        prev = input[n - 1]
        consumed = end
    }
}
