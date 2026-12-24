package org.avanegar.offlineasr

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * Raises the level of a quiet piece of 16 kHz audio: quiet speech is recognized worse. Louder audio
 * stays as it is, and nothing is clipped. Same algorithm as the web app's `raise-level.ts`.
 */
object LevelRaiser {
    /** Loudness the louder parts of a piece are raised to (root mean square, full scale is 1). */
    private const val TARGET = 0.1
    /** At most 30 dB, so that noise without speech stays noise. */
    private const val MAX_GAIN = 30.0
    /** 20 ms at 16 kHz. */
    private const val WINDOW = 320

    fun raise(samples: FloatArray) {
        val gain = gain(samples).toFloat()
        if (gain != 1f) for (i in samples.indices) samples[i] *= gain
    }

    /** 1 for audio that is loud enough, silent or too short to tell. */
    fun gain(samples: FloatArray): Double {
        val count = samples.size / WINDOW
        if (count == 0) return 1.0
        var peak = 0.0
        for (s in samples) peak = max(peak, abs(s.toDouble()))
        if (peak == 0.0) return 1.0
        val energy = DoubleArray(count) { w ->
            var sum = 0.0
            for (i in w * WINDOW until (w + 1) * WINDOW) sum += samples[i].toDouble() * samples[i]
            sum / WINDOW
        }
        energy.sort()
        // The loudest twentieth is left out: a click or a cough does not count.
        val loudness = sqrt(energy[((count - 1) * 0.95).toInt()])
        return max(1.0, min(min(MAX_GAIN, TARGET / max(loudness, 1e-9)), 1 / peak))
    }
}
