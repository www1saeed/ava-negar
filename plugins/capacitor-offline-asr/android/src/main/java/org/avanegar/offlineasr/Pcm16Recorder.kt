package org.avanegar.offlineasr

import java.io.File

/**
 * Records mono PCM 16-bit audio at [sampleRateHz] into a WAV file.
 *
 * TODO(#8) implementation outline:
 *  - AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, sampleRateHz,
 *      AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT,
 *      max(AudioRecord.getMinBufferSize(...), sampleRateHz / 2 * 2))
 *  - read loop on a dedicated thread, append ShortArray chunks to a RandomAccessFile
 *    after a 44-byte placeholder header
 *  - on stop: patch RIFF/data sizes in the header, return file + duration
 *  - optional: keep samples in memory as FloatArray for direct inference (skips WAV I/O)
 */
class Pcm16Recorder(private val sampleRateHz: Int, private val outputDir: File) {

    data class Result(val file: File, val durationMs: Long)

    private var startedAt: Long = 0
    private var current: File? = null

    val isRecording: Boolean get() = current != null

    fun start() {
        check(!isRecording) { "Recording is already running" }
        // TODO(#8): remove this line once the AudioRecord capture below exists.
        throw UnsupportedOperationException("16 kHz AudioRecord capture is not implemented yet")
        @Suppress("UNREACHABLE_CODE")
        outputDir.mkdirs()
        current = File(outputDir, "rec-${System.currentTimeMillis()}.wav")
        startedAt = System.currentTimeMillis()
        // TODO(#8): create AudioRecord, startRecording(), start the read thread.
    }

    fun stop(): Result {
        val file = current ?: error("No recording is running")
        current = null
        // TODO(#8): stop AudioRecord, join the read thread, finalize the WAV header.
        return Result(file, System.currentTimeMillis() - startedAt)
    }

    fun release() {
        current = null
        // TODO(#8): audioRecord?.release()
    }
}
