package org.avanegar.offlineasr

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.sin

/** The two gap cases are the same as in the web version's `pcm-audio.spec.ts`: both must cut alike. */
class PauseSplitterTest {
    private val rate = 1000

    /** 12 s: 600 windows of 20 ms, loud except for one silent gap at 5 s. */
    private fun withGap(ms: Int) = FloatArray(12_000) { if (it in 5000 until 5000 + ms) 0f else 0.5f }

    private fun cut(samples: FloatArray) = PauseSplitter.findSentenceEnd(samples, samples.size, rate)

    @Test
    fun `takes a gap of at least 250 ms as a pause and cuts in its middle`() {
        assertEquals(256 * 20 + 10, cut(withGap(260)))
    }

    @Test
    fun `does not take a 240 ms gap as a pause`() {
        // Without a pause the cut goes to the quietest window: the last one of the gap.
        assertEquals(261 * 20 + 10, cut(withGap(240)))
    }

    @Test
    fun `prefers the long pause at the end of a sentence to a later short one`() {
        val audio = FloatArray(28_000) { if (it in 20_000 until 21_000 || it in 26_000 until 26_260) 0f else 0.5f }
        assertTrue(cut(audio) in 20_000 until 21_000)
    }

    @Test
    fun `finds pauses above a noise floor, not only digital silence`() {
        val audio = FloatArray(28_000) { i ->
            (if (i in 25_000 until 26_000) 0.01 * sin(i.toDouble()) else 0.5 * sin(i / 3.0)).toFloat()
        }
        assertTrue(cut(audio) in 25_000 until 26_000)
    }

    @Test
    fun `looks only at the filled part of the buffer`() {
        val audio = withGap(260).copyOf(28_000) // The rest is silent, but not part of the audio.
        assertEquals(256 * 20 + 10, PauseSplitter.findSentenceEnd(audio, 12_000, rate))
    }

    @Test
    fun `keeps audio shorter than one window whole`() {
        assertEquals(5, PauseSplitter.findSentenceEnd(FloatArray(5), 5, rate))
    }
}
