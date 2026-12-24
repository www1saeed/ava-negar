package org.avanegar.offlineasr

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import java.io.File
import java.io.RandomAccessFile
import kotlin.math.max
import kotlin.math.sqrt

/**
 * Records mono PCM 16-bit audio at [sampleRateHz] into a WAV file.
 *
 * A dedicated thread reads from [AudioRecord] and appends to the file behind a 44-byte
 * header; [stop] patches the RIFF sizes. The caller must hold RECORD_AUDIO.
 */
class Pcm16Recorder(
    private val sampleRateHz: Int,
    private val outputDir: File,
    /** Loudness of the last [LEVELS_PER_SECOND]th of a second as root mean square, 0 to 1. */
    private val onLevel: (Double) -> Unit = {},
    /** Reading or writing failed, or the limit is reached: [stop] delivers what came before. */
    private val onInterrupted: () -> Unit = {},
) {

    /** [interrupted]: reading or writing failed on the way; the file holds what came before. */
    data class Result(val file: File, val durationMs: Long, val interrupted: Boolean)

    private class Session(val record: AudioRecord, val file: RandomAccessFile, val path: File, val thread: Thread) {
        @Volatile var running = true
        @Volatile var bytesWritten = 0L
        @Volatile var error: Throwable? = null
    }

    @Volatile private var session: Session? = null

    val isRecording: Boolean get() = session != null

    @SuppressLint("MissingPermission") // Checked by OfflineAsrPlugin before calling start().
    @Synchronized
    fun start(keep: List<File> = emptyList()) {
        check(session == null) { "Recording is already running" }
        val minBuffer = AudioRecord.getMinBufferSize(sampleRateHz, CHANNEL, ENCODING)
        require(minBuffer > 0) { "16 kHz mono PCM16 is not supported on this device ($minBuffer)" }
        // At least 0.5 s of audio so a slow reader thread does not drop samples.
        val bufferBytes = max(minBuffer, sampleRateHz)
        val record = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, sampleRateHz, CHANNEL, ENCODING, bufferBytes)
        if (record.state != AudioRecord.STATE_INITIALIZED) {
            record.release()
            error("Microphone could not be initialized")
        }

        outputDir.mkdirs()
        outputDir.listFiles { f -> f.name.startsWith("rec-") && keep.none { it.name == f.name } }?.forEach { it.delete() }
        val path = File(outputDir, "rec-${System.currentTimeMillis()}.wav")
        val file = RandomAccessFile(path, "rw").apply {
            setLength(0)
            write(ByteArray(WAV_HEADER_BYTES))
        }

        lateinit var s: Session
        val thread = Thread({ readLoop(s, sampleRateHz / LEVELS_PER_SECOND) }, "OfflineAsr-recorder")
        s = Session(record, file, path, thread)
        try {
            record.startRecording()
            // A failed start does not throw, it only shows here (e.g. another app has the microphone).
            check(record.recordingState == AudioRecord.RECORDSTATE_RECORDING) { "Microphone did not start" }
        } catch (e: Exception) {
            record.release()
            file.close()
            path.delete()
            throw e
        }
        session = s
        thread.start()
    }

    /** Ends the capture and frees the microphone; [stop] still delivers the recording. */
    @Synchronized
    fun finish() {
        val s = session ?: return
        s.running = false
        // Stopped already, e.g. pressed twice: then this does nothing.
        runCatching { s.record.stop() }
    }

    @Synchronized
    fun stop(): Result {
        val s = session ?: error("No recording is running")
        session = null
        s.running = false
        try {
            s.record.stop()
        } catch (_: IllegalStateException) {
            // Already stopped.
        }
        s.thread.join(2_000)
        s.record.release()
        writeWavHeader(s.file, s.bytesWritten, sampleRateHz)
        s.file.close()
        val error = s.error
        if (error != null && s.bytesWritten == 0L) throw IllegalStateException("Recording failed: ${error.message}", error)
        val samples = s.bytesWritten / 2
        return Result(s.path, samples * 1000 / sampleRateHz, interrupted = error != null)
    }

    @Synchronized
    fun release() {
        val s = session ?: return
        session = null
        s.running = false
        runCatching { s.record.stop() }
        s.thread.join(500)
        s.record.release()
        runCatching { s.file.close() }
        s.path.delete()
    }

    private fun readLoop(s: Session, chunkSamples: Int) {
        val shorts = ShortArray(chunkSamples)
        val bytes = ByteArray(chunkSamples * 2)
        try {
            while (s.running) {
                val n = s.record.read(shorts, 0, shorts.size)
                if (n < 0) error("AudioRecord.read returned $n")
                if (n == 0) continue
                var sum = 0.0
                for (i in 0 until n) {
                    val v = shorts[i].toInt()
                    sum += (v * v).toDouble()
                    bytes[2 * i] = (v and 0xFF).toByte() // little-endian
                    bytes[2 * i + 1] = (v shr 8 and 0xFF).toByte()
                }
                s.file.write(bytes, 0, n * 2)
                s.bytesWritten += n * 2
                if (s.bytesWritten >= MAX_BYTES_PER_HZ * sampleRateHz) {
                    // Forgotten, most likely: longer audio would be refused. What is there is fine.
                    s.running = false
                    runCatching { s.record.stop() }
                    runCatching { onInterrupted() }
                }
                // Only a display: whatever goes wrong there must not end the recording.
                runCatching { onLevel(sqrt(sum / n) / 32768) }
            }
            // Complete already now, in case the app ends before stop() fetches it.
            writeWavHeader(s.file, s.bytesWritten, sampleRateHz)
        } catch (t: Throwable) {
            // stop() can end a read with an error; that is no interruption.
            if (!s.running) return
            s.error = t
            runCatching { onInterrupted() }
        }
    }

    companion object {
        private const val CHANNEL = AudioFormat.CHANNEL_IN_MONO
        private const val ENCODING = AudioFormat.ENCODING_PCM_16BIT
        private const val LEVELS_PER_SECOND = 10
        const val WAV_HEADER_BYTES = 44
        /** Two bytes a sample, a minute less than the converter takes. */
        private const val MAX_BYTES_PER_HZ = (AudioDecoder.MAX_SECONDS - 60) * 2L

        /**
         * Recordings that never became text, oldest first: the process ended before. A header that
         * was not finished, because the process ended while recording, is completed.
         */
        fun leftovers(dir: File, sampleRateHz: Int): List<Result> =
            dir.listFiles { f -> f.name.startsWith("rec-") }.orEmpty().sortedBy { it.name }.mapNotNull { path ->
                val dataBytes = (path.length() - WAV_HEADER_BYTES) / 2 * 2
                if (dataBytes <= 0) {
                    path.delete()
                    return@mapNotNull null
                }
                // One that cannot be read must not hide the others.
                runCatching {
                    RandomAccessFile(path, "rw").use { file ->
                        file.seek(WAV_HEADER_BYTES - 4L)
                        val finished = Integer.reverseBytes(file.readInt()).toLong() == dataBytes
                        if (!finished) writeWavHeader(file, dataBytes, sampleRateHz)
                        Result(path, dataBytes / 2 * 1000 / sampleRateHz, interrupted = !finished)
                    }
                }.getOrNull()
            }

        /** Writes a canonical 44-byte PCM16 mono WAV header at the start of [file]. */
        fun writeWavHeader(file: RandomAccessFile, dataBytes: Long, sampleRateHz: Int) {
            val header = java.nio.ByteBuffer.allocate(WAV_HEADER_BYTES).order(java.nio.ByteOrder.LITTLE_ENDIAN).apply {
                put("RIFF".toByteArray(Charsets.US_ASCII))
                putInt((36 + dataBytes).toInt())
                put("WAVE".toByteArray(Charsets.US_ASCII))
                put("fmt ".toByteArray(Charsets.US_ASCII))
                putInt(16) // PCM chunk size
                putShort(1) // PCM
                putShort(1) // mono
                putInt(sampleRateHz)
                putInt(sampleRateHz * 2) // byte rate
                putShort(2) // block align
                putShort(16) // bits per sample
                put("data".toByteArray(Charsets.US_ASCII))
                putInt(dataBytes.toInt())
            }
            file.seek(0)
            file.write(header.array())
        }
    }
}
