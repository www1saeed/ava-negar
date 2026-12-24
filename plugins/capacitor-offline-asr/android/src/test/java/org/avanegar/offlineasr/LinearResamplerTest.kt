package org.avanegar.offlineasr

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Test

class LinearResamplerTest {
    private fun resample(from: Int, to: Int, vararg chunks: FloatArray): FloatArray {
        val resampler = LinearResampler(from, to)
        val all = FloatArrayBuilder(1)
        val out = FloatArrayBuilder(1)
        for (chunk in chunks) {
            out.clear()
            resampler.process(chunk, chunk.size, out)
            for (i in 0 until out.size) all.add(out.buffer[i])
        }
        return all.buffer.copyOf(all.size)
    }

    @Test
    fun `passes audio at the target rate through`() {
        assertArrayEquals(floatArrayOf(1f, 2f, 3f), resample(16_000, 16_000, floatArrayOf(1f, 2f), floatArrayOf(3f)), 0f)
    }

    @Test
    fun `interpolates between samples`() {
        assertArrayEquals(floatArrayOf(0f, 0.5f, 1f, 1.5f), resample(8_000, 16_000, floatArrayOf(0f, 1f, 2f)), 1e-6f)
    }

    @Test
    fun `gives the same result however the audio is cut into chunks`() {
        val audio = FloatArray(1000) { it / 1000f }
        val whole = resample(44_100, 16_000, audio)
        assertEquals(1000 * 16_000 / 44_100, whole.size, 1)
        for (size in listOf(1, 2, 7, 333)) {
            val chunks = audio.toList().chunked(size).map { it.toFloatArray() }.toTypedArray()
            assertArrayEquals("chunks of $size", whole, resample(44_100, 16_000, *chunks), 1e-6f)
        }
    }

    private fun assertEquals(expected: Int, actual: Int, delta: Int) =
        assertEquals(expected.toDouble(), actual.toDouble(), delta.toDouble())
}
