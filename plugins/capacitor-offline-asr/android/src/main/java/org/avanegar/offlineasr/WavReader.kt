package org.avanegar.offlineasr

import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Reads a PCM 16-bit WAV file into mono float samples in [-1, 1] at [TARGET_RATE] Hz.
 * Stereo is down-mixed; other sample rates are resampled linearly (good enough for speech).
 * Compressed formats (M4A, MP3, …) are not handled here – see issue #10.
 */
object WavReader {
    const val TARGET_RATE = 16_000

    fun readMono16k(file: File): FloatArray {
        val bytes = file.readBytes()
        val buf = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
        require(bytes.size >= 12 && ascii(bytes, 0) == "RIFF" && ascii(bytes, 8) == "WAVE") {
            "Not a WAV file: ${file.name}"
        }

        var channels = 0
        var rate = 0
        var bits = 0
        var dataOffset = -1
        var dataSize = 0
        var pos = 12
        while (pos + 8 <= bytes.size) {
            val id = ascii(bytes, pos)
            val size = buf.getInt(pos + 4)
            val body = pos + 8
            when (id) {
                "fmt " -> {
                    require(buf.getShort(body).toInt() == 1) { "Only PCM WAV is supported" }
                    channels = buf.getShort(body + 2).toInt()
                    rate = buf.getInt(body + 4)
                    bits = buf.getShort(body + 14).toInt()
                }
                "data" -> {
                    dataOffset = body
                    // Recorders sometimes leave 0 or a too-large size: clamp to the file.
                    dataSize = if (size <= 0 || body + size > bytes.size) bytes.size - body else size
                    break
                }
            }
            pos = body + size + (size and 1) // chunks are word-aligned
        }
        require(dataOffset >= 0 && channels > 0 && rate > 0) { "WAV header incomplete: ${file.name}" }
        require(bits == 16) { "Only 16-bit WAV is supported (got $bits bit)" }

        val frames = dataSize / (2 * channels)
        val mono = FloatArray(frames)
        for (f in 0 until frames) {
            var sum = 0f
            for (c in 0 until channels) sum += buf.getShort(dataOffset + 2 * (f * channels + c)) / 32768f
            mono[f] = sum / channels
        }
        return if (rate == TARGET_RATE) mono else resampleLinear(mono, rate, TARGET_RATE)
    }

    fun resampleLinear(input: FloatArray, from: Int, to: Int): FloatArray {
        if (input.isEmpty()) return input
        val outLen = (input.size.toLong() * to / from).toInt()
        val out = FloatArray(outLen)
        val step = from.toDouble() / to
        for (i in 0 until outLen) {
            val x = i * step
            val i0 = x.toInt().coerceAtMost(input.size - 1)
            val i1 = (i0 + 1).coerceAtMost(input.size - 1)
            val t = (x - i0).toFloat()
            out[i] = input[i0] * (1 - t) + input[i1] * t
        }
        return out
    }

    private fun ascii(b: ByteArray, at: Int) = String(b, at, 4, Charsets.US_ASCII)
}
