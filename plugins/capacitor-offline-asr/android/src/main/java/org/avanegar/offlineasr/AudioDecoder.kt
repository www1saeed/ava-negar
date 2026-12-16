package org.avanegar.offlineasr

import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import java.io.File
import java.nio.ByteOrder

/**
 * Decodes any audio file Android can read (WAV, M4A/AAC, MP3, OGG/Opus, FLAC, AMR, …) into
 * 16 kHz mono float samples in [-1, 1]. Accepts absolute paths and `content://` URIs.
 *
 * Plain PCM16 WAV files (our own recordings) take the fast path through [WavReader].
 * Everything else goes through MediaExtractor + MediaCodec; channels are down-mixed and
 * resampled chunk by chunk, so memory stays at the size of the 16 kHz result.
 */
object AudioDecoder {
    const val MAX_SECONDS = 30 * 60
    private const val TIMEOUT_US = 10_000L

    fun decodeMono16k(context: Context, source: String): FloatArray {
        val isUri = source.startsWith("content://") || source.startsWith("file://")
        if (!isUri && source.endsWith(".wav", ignoreCase = true)) {
            try {
                return WavReader.readMono16k(File(source))
            } catch (_: IllegalArgumentException) {
                // Not PCM16 (e.g. float or µ-law WAV): let MediaCodec handle it.
            }
        }

        val extractor = MediaExtractor()
        try {
            if (isUri) extractor.setDataSource(context, Uri.parse(source), null) else extractor.setDataSource(source)
            val track = (0 until extractor.trackCount).firstOrNull {
                extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
            } ?: throw IllegalArgumentException("The file contains no audio track")
            extractor.selectTrack(track)
            val format = extractor.getTrackFormat(track)
            if (format.containsKey(MediaFormat.KEY_DURATION)) {
                val seconds = format.getLong(MediaFormat.KEY_DURATION) / 1_000_000
                require(seconds <= MAX_SECONDS) { "Audio is ${seconds / 60} min long; the limit is ${MAX_SECONDS / 60} min" }
            }
            return decodeTrack(extractor, format)
        } finally {
            extractor.release()
        }
    }

    private fun decodeTrack(extractor: MediaExtractor, format: MediaFormat): FloatArray {
        val mime = format.getString(MediaFormat.KEY_MIME) ?: throw IllegalArgumentException("Unknown audio format")
        val codec = MediaCodec.createDecoderByType(mime)
        val out = FloatArrayBuilder()
        val maxSamples = MAX_SECONDS * WavReader.TARGET_RATE
        try {
            codec.configure(format, null, null, 0)
            codec.start()

            var channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
            var encoding = AudioFormat.ENCODING_PCM_16BIT
            var resampler = LinearResampler(format.getInteger(MediaFormat.KEY_SAMPLE_RATE), WavReader.TARGET_RATE)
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
                        if (rate != resampler.from) resampler = LinearResampler(rate, WavReader.TARGET_RATE)
                    }
                    outIndex >= 0 -> {
                        if (info.size > 0) {
                            val buf = codec.getOutputBuffer(outIndex) ?: error("No output buffer")
                            buf.order(ByteOrder.nativeOrder()).position(info.offset).limit(info.offset + info.size)
                            val frames = when (encoding) {
                                AudioFormat.ENCODING_PCM_FLOAT -> info.size / 4 / channels
                                AudioFormat.ENCODING_PCM_16BIT -> info.size / 2 / channels
                                else -> throw IllegalArgumentException("Unsupported PCM encoding $encoding")
                            }
                            if (mono.size < frames) mono = FloatArray(frames)
                            for (f in 0 until frames) {
                                var sum = 0f
                                for (c in 0 until channels) {
                                    sum += if (encoding == AudioFormat.ENCODING_PCM_FLOAT) buf.float else buf.short / 32768f
                                }
                                mono[f] = sum / channels
                            }
                            resampler.process(mono, frames, out)
                            if (out.size > maxSamples) {
                                throw IllegalArgumentException("Audio is longer than ${MAX_SECONDS / 60} min")
                            }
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
        return out.toArray()
    }
}

/** Growable float buffer (avoids boxing in MutableList<Float>). */
class FloatArrayBuilder(initialCapacity: Int = 16_000 * 30) {
    private var data = FloatArray(initialCapacity)
    var size = 0
        private set

    fun add(v: Float) {
        if (size == data.size) data = data.copyOf(data.size * 2)
        data[size++] = v
    }

    fun toArray(): FloatArray = data.copyOf(size)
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
