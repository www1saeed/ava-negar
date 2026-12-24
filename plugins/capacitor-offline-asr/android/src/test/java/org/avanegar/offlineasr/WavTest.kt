package org.avanegar.offlineasr

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder

private const val IMA = 0x11
private const val MS = 0x02

class AdpcmWavTest {
    private fun bytes(size: Int, fill: ByteBuffer.() -> Unit): ByteArray =
        ByteBuffer.allocate(size).order(ByteOrder.LITTLE_ENDIAN).apply(fill).array()

    private fun wav(format: Int, block: ByteArray, blockAlign: Int = block.size, samples: Int? = null, dataSize: Int = block.size) =
        bytes(36 + (if (samples != null) 12 else 0) + 8 + block.size) {
            put("RIFF".toByteArray()).putInt(capacity() - 8).put("WAVE".toByteArray())
            put("fmt ".toByteArray()).putInt(16).putShort(format.toShort()).putShort(1) // mono
            putInt(16_000).putInt(0).putShort(blockAlign.toShort()).putShort(4)
            if (samples != null) put("fact".toByteArray()).putInt(4).putInt(samples)
            put("data".toByteArray()).putInt(dataSize).put(block)
        }

    private fun decode(wav: ByteArray, maxSamples: Long = 1000): List<Int> {
        val out = mutableListOf<Int>()
        val n = AdpcmWav.decode({ wav.inputStream() }, { s, count -> for (i in 0 until count) out += (s[i] * 32768).toInt() }, maxSamples) {
            IllegalArgumentException("too long")
        }
        assertEquals(out.size.toLong(), n)
        return out
    }

    /** Starts at 1000 with the smallest step; the nibbles 7, 7, then 0 (worked out by hand). */
    private val imaBlock = bytes(8) { putShort(1000).put(0).put(0).put(0x77).put(0).put(0).put(0) }

    @Test
    fun `decodes IMA ADPCM`() {
        // 7 with step 7 adds 11, 7 with step 16 adds 30; then an eighth (rounded down) of 34, 31, 28, 25, 23, 21.
        assertEquals(listOf(1000, 1011, 1041, 1045, 1048, 1051, 1054, 1056, 1058), decode(wav(IMA, imaBlock)))
    }

    @Test
    fun `decodes Microsoft ADPCM`() {
        // Coefficients (1, 0), step 16, the samples 50 and 100; the nibbles +1 and -1.
        val block = bytes(8) { put(0).putShort(16).putShort(100).putShort(50).put(0x1F) }
        assertEquals(listOf(50, 100, 116, 100), decode(wav(MS, block)))
    }

    @Test
    fun `the fact chunk trims the padding of the last block`() {
        assertEquals(listOf(1000, 1011, 1041), decode(wav(IMA, imaBlock, samples = 3)))
    }

    @Test
    fun `decodes a cut-off file up to where it ends`() {
        val wav = wav(IMA, imaBlock, dataSize = 800)
        assertEquals(9, decode(wav).size)
    }

    @Test
    fun `refuses audio over the limit`() {
        val e = assertThrows(IllegalArgumentException::class.java) { decode(wav(IMA, imaBlock), maxSamples = 5) }
        assertEquals("too long", e.message)
    }

    @Test
    fun `recognizes ADPCM and leaves other files alone`() {
        assertTrue(AdpcmWav.isAdpcm { wav(IMA, imaBlock).inputStream() })
        assertFalse(AdpcmWav.isAdpcm { wav(1, imaBlock).inputStream() }) // PCM
        assertFalse(AdpcmWav.isAdpcm { "ID3 not a wave file".byteInputStream() })
        assertFalse(AdpcmWav.isAdpcm { ByteArray(0).inputStream() })
        // A damaged header: the block has no room for samples.
        assertFalse(AdpcmWav.isAdpcm { wav(IMA, imaBlock, blockAlign = 4).inputStream() })
    }
}

class WavHeaderTest {
    @get:Rule val folder = TemporaryFolder()

    @Test
    fun `describes 16 bit mono PCM`() {
        val path = folder.newFile("rec.wav")
        RandomAccessFile(path, "rw").use { file ->
            file.write(ByteArray(Pcm16Recorder.WAV_HEADER_BYTES + 6))
            Pcm16Recorder.writeWavHeader(file, 6, 16_000)
        }
        val header = ByteBuffer.wrap(path.readBytes()).order(ByteOrder.LITTLE_ENDIAN)
        fun tag(at: Int) = String(header.array(), at, 4, Charsets.US_ASCII)
        assertEquals(50, header.capacity())
        assertEquals(listOf("RIFF", "WAVE", "fmt ", "data"), listOf(0, 8, 12, 36).map(::tag))
        assertArrayEquals(intArrayOf(42, 16, 16_000, 32_000, 6), intArrayOf(4, 16, 24, 28, 40).map(header::getInt).toIntArray())
        // PCM, mono, block align, bits per sample
        assertEquals(listOf(1, 1, 2, 16), listOf(20, 22, 32, 34).map { header.getShort(it).toInt() })
    }
}

class LeftoversTest {
    @get:Rule val folder = TemporaryFolder()

    @Test
    fun `offers what was left, completes an unfinished header and drops an empty file`() {
        val rate = 16_000
        val finished = folder.newFile("rec-1.wav")
        RandomAccessFile(finished, "rw").use { it.setLength(44 + 32_000); Pcm16Recorder.writeWavHeader(it, 32_000, rate) }
        val killed = folder.newFile("rec-2.wav").apply { writeBytes(ByteArray(44 + 16_001)) }
        val empty = folder.newFile("rec-3.wav").apply { writeBytes(ByteArray(44)) }
        folder.newFile("other.wav")

        val found = Pcm16Recorder.leftovers(folder.root, rate)

        assertEquals(listOf(finished, killed), found.map { it.file })
        assertEquals(listOf(1000L, 500L), found.map { it.durationMs })
        assertEquals(listOf(false, true), found.map { it.interrupted })
        val header = ByteBuffer.wrap(killed.readBytes()).order(ByteOrder.LITTLE_ENDIAN)
        assertEquals(16_000, header.getInt(40))
        assertFalse(empty.exists())
        assertFalse(Pcm16Recorder.leftovers(folder.root, rate)[1].interrupted)
    }
}
