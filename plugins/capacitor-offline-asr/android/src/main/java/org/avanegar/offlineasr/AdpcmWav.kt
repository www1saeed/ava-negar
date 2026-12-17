package org.avanegar.offlineasr

import java.io.DataInputStream
import java.io.EOFException
import java.io.InputStream

/**
 * Decoder for ADPCM-compressed WAV files (IMA/DVI ADPCM, format 0x11, and Microsoft ADPCM,
 * format 0x02), which old dictaphones and Windows recorders wrote and MediaCodec cannot read.
 * Same algorithm as the web app's `adpcm-wav.ts`. Streams block by block: the whole file is
 * never in memory.
 */
object AdpcmWav {
    private const val MS_ADPCM = 0x0002
    private const val IMA_ADPCM = 0x0011

    private val IMA_STEPS = intArrayOf(
        7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73,
        80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494,
        544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499,
        2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487,
        12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767,
    )
    private val IMA_INDEX = intArrayOf(-1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8)
    private val MS_ADAPT = intArrayOf(230, 230, 230, 230, 307, 409, 512, 614, 768, 614, 512, 409, 307, 230, 230, 230)
    private val MS_COEFFICIENTS = arrayOf(
        intArrayOf(256, 0), intArrayOf(512, -256), intArrayOf(0, 0), intArrayOf(192, 64),
        intArrayOf(240, 0), intArrayOf(460, -208), intArrayOf(392, -232),
    )

    private class Header(
        val format: Int,
        val channels: Int,
        val sampleRate: Int,
        val blockAlign: Int,
        val samplesPerBlock: Int,
        val coefficients: Array<IntArray>,
        val totalSamples: Long?,
        val dataLength: Long,
    )

    /** True if the first bytes are a RIFF/WAVE header whose format is IMA or MS ADPCM. */
    fun isAdpcm(open: () -> InputStream): Boolean = try {
        open().use { readHeader(DataInputStream(it.buffered())) != null }
    } catch (_: Exception) {
        false
    }

    /**
     * Decodes the file into 16 kHz mono samples for [sink]; returns how many were delivered.
     * Throws when the audio is longer than [maxSamples] at 16 kHz.
     */
    fun decode(open: () -> InputStream, sink: SampleSink, maxSamples: Long, tooLong: () -> Exception): Long {
        open().use { raw ->
            val input = DataInputStream(raw.buffered(64 * 1024))
            val h = readHeader(input) ?: throw IllegalArgumentException("Not an ADPCM WAV file")
            val frames = h.totalSamples ?: (h.dataLength / h.blockAlign * h.samplesPerBlock)
            if (frames * AudioDecoder.TARGET_RATE / h.sampleRate > maxSamples) throw tooLong()

            val block = ByteArray(h.blockAlign)
            val pcm = Array(h.channels) { FloatArray(h.samplesPerBlock) }
            val mono = FloatArray(h.samplesPerBlock)
            val resampler = LinearResampler(h.sampleRate, AudioDecoder.TARGET_RATE)
            val out = FloatArrayBuilder(AudioDecoder.TARGET_RATE)
            var remainingBytes = h.dataLength
            var remainingFrames = h.totalSamples ?: Long.MAX_VALUE
            var delivered = 0L
            while (remainingBytes > 0 && remainingFrames > 0) {
                val want = minOf(h.blockAlign.toLong(), remainingBytes).toInt()
                val got = readFully(input, block, want)
                if (got <= 0) break
                remainingBytes -= got
                var n = if (h.format == IMA_ADPCM) imaBlock(block, got, h, pcm) else msBlock(block, got, h, pcm)
                if (n > remainingFrames) n = remainingFrames.toInt()
                remainingFrames -= n
                for (i in 0 until n) {
                    var sum = 0f
                    for (c in 0 until h.channels) sum += pcm[c][i]
                    mono[i] = sum / h.channels
                }
                out.clear()
                resampler.process(mono, n, out)
                delivered += out.size
                if (delivered > maxSamples) throw tooLong()
                if (out.size > 0) sink.accept(out.buffer, out.size)
                if (got < want) break
            }
            return delivered
        }
    }

    private fun readFully(input: InputStream, buffer: ByteArray, length: Int): Int {
        var read = 0
        while (read < length) {
            val n = input.read(buffer, read, length - read)
            if (n < 0) break
            read += n
        }
        return read
    }

    private fun DataInputStream.u16(): Int = readUnsignedByte() or (readUnsignedByte() shl 8)
    private fun DataInputStream.u32(): Long = u16().toLong() or (u16().toLong() shl 16)
    private fun DataInputStream.tag(): String = String(ByteArray(4).also { readFully(it) }, Charsets.US_ASCII)

    private fun DataInputStream.skipExactly(count: Long) {
        var left = count
        while (left > 0) {
            val n = skip(left)
            if (n <= 0) {
                if (read() < 0) throw EOFException()
                left--
            } else {
                left -= n
            }
        }
    }

    /** Reads up to the start of the data chunk; null if this is not an ADPCM WAV file. */
    private fun readHeader(input: DataInputStream): Header? {
        if (input.tag() != "RIFF") return null
        input.u32()
        if (input.tag() != "WAVE") return null
        var format = 0
        var channels = 0
        var sampleRate = 0
        var blockAlign = 0
        var samplesPerBlock = 0
        var coefficients = MS_COEFFICIENTS
        var totalSamples: Long? = null
        while (true) {
            val id = try { input.tag() } catch (_: EOFException) { return null }
            val size = input.u32()
            when {
                id == "fmt " && size >= 16 -> {
                    format = input.u16()
                    if (format != IMA_ADPCM && format != MS_ADPCM) return null
                    channels = input.u16()
                    sampleRate = input.u32().toInt()
                    input.u32() // bytes per second
                    blockAlign = input.u16()
                    input.u16() // bits per sample
                    var read = 16L
                    if (size >= 20) {
                        val extra = input.u16()
                        read += 2
                        if (extra >= 2) {
                            samplesPerBlock = input.u16()
                            read += 2
                        }
                        if (format == MS_ADPCM && extra >= 4) {
                            val count = input.u16()
                            read += 2
                            if (count > 0 && 22 + count * 4L <= size) {
                                coefficients = Array(count) { intArrayOf(input.u16().toShort().toInt(), input.u16().toShort().toInt()) }
                                read += count * 4L
                            }
                        }
                    }
                    input.skipExactly(size - read + (size and 1))
                    val header = if (format == IMA_ADPCM) 4 else 7
                    require(channels in 1..8 && sampleRate > 0 && blockAlign > header * channels) { "Damaged ADPCM WAV header" }
                    // The block size decides; a missing or wrong count in the header is recomputed from it.
                    val fromBlock = if (format == IMA_ADPCM) {
                        (blockAlign - 4 * channels) * 8 / (4 * channels) + 1
                    } else {
                        (blockAlign - 7 * channels) * 2 / channels + 2
                    }
                    if (samplesPerBlock <= 0 || samplesPerBlock > fromBlock) samplesPerBlock = fromBlock
                }
                id == "fact" && size >= 4 -> {
                    totalSamples = input.u32()
                    input.skipExactly(size - 4 + (size and 1))
                }
                id == "data" -> {
                    if (format == 0) return null
                    return Header(format, channels, sampleRate, blockAlign, samplesPerBlock, coefficients, totalSamples, size)
                }
                else -> input.skipExactly(size + (size and 1))
            }
        }
    }

    private fun int16(b: ByteArray, at: Int): Int = ((b[at].toInt() and 0xff) or (b[at + 1].toInt() shl 8)).toShort().toInt()
    private fun clamp16(v: Int): Int = if (v > 32767) 32767 else if (v < -32768) -32768 else v

    /** IMA ADPCM block: per channel a 4-byte header, then 4 bytes (8 samples) per channel in turn. */
    private fun imaBlock(b: ByteArray, length: Int, h: Header, out: Array<FloatArray>): Int {
        val ch = h.channels
        if (length < 4 * ch) return 0
        val predictor = IntArray(ch)
        val index = IntArray(ch)
        for (c in 0 until ch) {
            predictor[c] = int16(b, c * 4)
            index[c] = minOf(88, b[c * 4 + 2].toInt() and 0xff)
            out[c][0] = predictor[c] / 32768f
        }
        val groups = (length - 4 * ch) / (4 * ch)
        for (g in 0 until groups) {
            for (c in 0 until ch) {
                val base = 4 * ch + (g * ch + c) * 4
                for (k in 0 until 8) {
                    val byte = b[base + (k shr 1)].toInt() and 0xff
                    val nibble = if (k and 1 == 1) byte shr 4 else byte and 0x0f
                    val step = IMA_STEPS[index[c]]
                    var diff = step shr 3
                    if (nibble and 1 != 0) diff += step shr 2
                    if (nibble and 2 != 0) diff += step shr 1
                    if (nibble and 4 != 0) diff += step
                    predictor[c] = clamp16(if (nibble and 8 != 0) predictor[c] - diff else predictor[c] + diff)
                    index[c] = (index[c] + IMA_INDEX[nibble]).coerceIn(0, 88)
                    val pos = 1 + g * 8 + k
                    if (pos < h.samplesPerBlock) out[c][pos] = predictor[c] / 32768f
                }
            }
        }
        return minOf(1 + groups * 8, h.samplesPerBlock)
    }

    /** Microsoft ADPCM block: predictor, delta and two samples per channel, then interleaved nibbles. */
    private fun msBlock(b: ByteArray, length: Int, h: Header, out: Array<FloatArray>): Int {
        val ch = h.channels
        if (length < 7 * ch) return 0
        val coef1 = IntArray(ch)
        val coef2 = IntArray(ch)
        val delta = IntArray(ch)
        val s1 = IntArray(ch)
        val s2 = IntArray(ch)
        for (c in 0 until ch) {
            val pair = h.coefficients[minOf(b[c].toInt() and 0xff, h.coefficients.size - 1)]
            coef1[c] = pair[0]
            coef2[c] = pair[1]
            delta[c] = int16(b, ch + 2 * c)
            s1[c] = int16(b, 3 * ch + 2 * c)
            s2[c] = int16(b, 5 * ch + 2 * c)
            out[c][0] = s2[c] / 32768f
            out[c][1] = s1[c] / 32768f
        }
        val nibbles = minOf((length - 7 * ch) * 2, (h.samplesPerBlock - 2) * ch)
        for (n in 0 until nibbles) {
            val byte = b[7 * ch + (n shr 1)].toInt() and 0xff
            val code = if (n and 1 == 1) byte and 0x0f else byte shr 4
            val c = n % ch
            val predicted = (s1[c] * coef1[c] + s2[c] * coef2[c]) shr 8
            val sample = clamp16(predicted + (if (code >= 8) code - 16 else code) * delta[c])
            s2[c] = s1[c]
            s1[c] = sample
            delta[c] = maxOf(16, (MS_ADAPT[code] * delta[c]) shr 8)
            out[c][2 + n / ch] = sample / 32768f
        }
        return 2 + nibbles / ch
    }
}
