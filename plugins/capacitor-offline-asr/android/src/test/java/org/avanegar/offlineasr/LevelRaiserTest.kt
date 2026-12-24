package org.avanegar.offlineasr

import org.junit.Assert.assertEquals
import org.junit.Test

/** The same cases as in the web version's `raise-level.spec.ts`: both must raise alike. */
class LevelRaiserTest {
    /** Four seconds, a quarter of them at [speech], the rest at [noise]. */
    private fun audio(speech: Float, noise: Float) = FloatArray(64_000) { if (it % 16_000 < 4_000) speech else noise }

    @Test
    fun `raises quiet speech to the target`() {
        val samples = audio(0.01f, 0.0005f)
        LevelRaiser.raise(samples)
        assertEquals(0.1f, samples[0], 1e-4f)
        assertEquals(0.005f, samples[8_000], 1e-4f)
    }

    @Test
    fun `raises by 30 dB at most and leaves loud, silent and very short audio alone`() {
        assertEquals(30.0, LevelRaiser.gain(audio(0.001f, 0f)), 0.0)
        assertEquals(1.0, LevelRaiser.gain(audio(0.2f, 0.001f)), 0.0)
        assertEquals(1.0, LevelRaiser.gain(audio(0f, 0f)), 0.0)
        assertEquals(1.0, LevelRaiser.gain(audio(0.01f, 0f).copyOf(319)), 0.0)
    }

    @Test
    fun `leaves noise without speech alone`() {
        assertEquals(1.0, LevelRaiser.gain(audio(0.003f, 0.003f)), 0.0)
        assertEquals(1.0, LevelRaiser.gain(audio(0.005f, 0.003f)), 0.0)
    }

    @Test
    fun `raises in spite of a click, which is clamped`() {
        val samples = audio(0.01f, 0.0005f).also { it[30_000] = 0.6f }
        assertEquals(10.0, LevelRaiser.gain(samples), 1e-4)
        LevelRaiser.raise(samples)
        assertEquals(1f, samples[30_000], 0f)
    }

    @Test
    fun `does not clip a short loud word in a long pause`() {
        val samples = audio(0.002f, 0.0005f).also { it.fill(0.5f, 0, 1_600) }
        assertEquals(2.0, LevelRaiser.gain(samples), 1e-6)
    }

    @Test
    fun `leaves damaged audio as it is`() {
        val samples = audio(0.01f, 0.0005f).also { it[5] = Float.NaN }
        assertEquals(1.0, LevelRaiser.gain(samples), 0.0)
    }
}
