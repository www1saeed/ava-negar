package org.avanegar.offlineasr

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * Raises the level of a quiet piece of 16 kHz audio: quiet speech is recognized worse. Louder audio
 * and noise without speech stay as they are. Same algorithm as the web app's `raise-level.ts`.
 */
object LevelRaiser {
    /** Loudness the louder parts of a piece are raised to (root mean square, full scale is 1). */
    private const val TARGET = 0.1
    /** At most 30 dB. */
    private const val MAX_GAIN = 30.0
    /** Speech stands out from its pauses by at least 10 dB; noise alone does not and stays quiet. */
    private const val MIN_CONTRAST = 10
    /** 20 ms at 16 kHz. */
    private const val WINDOW = 320

    fun raise(samples: FloatArray) {
        val gain = gain(samples).toFloat()
        if (gain != 1f) for (i in samples.indices) samples[i] = (samples[i] * gain).coerceIn(-1f, 1f)
    }

    /** 1 for audio that is loud enough, silent, only noise, damaged or too short to tell. */
    fun gain(samples: FloatArray): Double {
        val count = samples.size / WINDOW
        if (count == 0) return 1.0
        val energy = DoubleArray(count)
        val peaks = DoubleArray(count)
        for (w in 0 until count) {
            var sum = 0.0
            for (i in w * WINDOW until (w + 1) * WINDOW) {
                val s = samples[i].toDouble()
                sum += s * s
                peaks[w] = max(peaks[w], abs(s))
            }
            // Not a number, from a damaged file: leave everything as it is.
            if (!sum.isFinite()) return 1.0
            energy[w] = sum / WINDOW
        }
        energy.sort()
        peaks.sort()
        fun at(share: Double) = ((count - 1) * share).toInt()
        val loud = energy[at(0.95)]
        if (loud == 0.0 || loud < energy[at(0.1)] * MIN_CONTRAST) return 1.0
        // Without the loudest hundredth: a click must not keep the speech quiet. It is clamped.
        val limit = 1 / peaks[at(0.99)]
        return max(1.0, min(min(MAX_GAIN, TARGET / sqrt(loud)), limit))
    }
}
