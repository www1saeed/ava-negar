package org.avanegar.offlineasr

import org.junit.Assert.assertEquals
import org.junit.Test

/** The same cases as in the web version's `raise-level.spec.ts`: both must raise alike. */
class LevelRaiserTest {
    private fun level(value: Float, length: Int = 16_000) = FloatArray(length) { value }

    @Test
    fun `raises quiet audio to the target`() {
        val samples = level(0.01f)
        LevelRaiser.raise(samples)
        assertEquals(0.1f, samples[0], 1e-4f)
    }

    @Test
    fun `raises by 30 dB at most and leaves loud, silent and very short audio alone`() {
        assertEquals(30.0, LevelRaiser.gain(level(0.001f)), 0.0)
        assertEquals(1.0, LevelRaiser.gain(level(0.2f)), 0.0)
        assertEquals(1.0, LevelRaiser.gain(level(0f)), 0.0)
        assertEquals(1.0, LevelRaiser.gain(level(0.01f, 319)), 0.0)
    }

    @Test
    fun `never clips, so a single word in a long pause keeps its shape`() {
        val samples = level(0.001f).also { it.fill(0.5f, 0, 320) }
        assertEquals(2.0, LevelRaiser.gain(samples), 1e-6)
    }
}
