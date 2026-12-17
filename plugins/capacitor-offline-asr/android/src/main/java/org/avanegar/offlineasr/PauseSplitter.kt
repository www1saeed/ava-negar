package org.avanegar.offlineasr

/**
 * Where to cut long audio for the recognizer: the longest clear pause in the last seconds before
 * the limit, where a sentence most likely ends (in Persian the verb closes the sentence and
 * speakers pause after it). Without such a pause, the quietest window, so words are rarely cut.
 * Same algorithm as the web app's `findSentenceEnd` in `pcm-audio.ts`.
 */
object PauseSplitter {
    private const val WINDOW_MS = 20
    private const val SEARCH_SECONDS = 12
    private const val MIN_PAUSE_MS = 250

    /** Index in `samples[0 until length]` where the piece should end. */
    fun findSentenceEnd(samples: FloatArray, length: Int, rate: Int): Int {
        val window = maxOf(1, rate * WINDOW_MS / 1000)
        val search = minOf(length, SEARCH_SECONDS * rate)
        // Rounded up, as on the web: a gap counts only if it lasts at least MIN_PAUSE_MS.
        val minPause = maxOf(1, (MIN_PAUSE_MS + WINDOW_MS - 1) / WINDOW_MS)
        val from = length - search
        val count = search / window
        if (count == 0) return length
        val energy = DoubleArray(count) { w ->
            var sum = 0.0
            for (i in from + w * window until from + (w + 1) * window) sum += samples[i] * samples[i]
            sum / window
        }
        // Quiet means close to the noise floor of this stretch, and well below its typical loudness.
        val sorted = energy.sortedArray()
        val quiet = maxOf(minOf(sorted[count / 10] * 4, sorted[count / 2] * 0.25), 1e-9)
        var best = -1
        var bestLength = 0
        var run = 0
        for (w in 0..count) {
            if (w < count && energy[w] <= quiet) {
                run++
                continue
            }
            // Ties go to the later pause: longer pieces, fewer cuts.
            if (run > 0 && run >= bestLength) {
                bestLength = run
                best = w - (run + 1) / 2
            }
            run = 0
        }
        var quietest = 0
        for (w in 1 until count) if (energy[w] <= energy[quietest]) quietest = w
        val at = if (bestLength >= minPause) best else quietest
        return from + at * window + window / 2
    }
}
