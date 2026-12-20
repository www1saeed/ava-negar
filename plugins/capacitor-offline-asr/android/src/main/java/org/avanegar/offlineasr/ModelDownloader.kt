package org.avanegar.offlineasr

import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * Downloads the files of a [ModelSpec] once. Partial files (`*.part`) are resumed with an
 * HTTP Range request; complete files are verified against their SHA-256 and then renamed.
 * Runs on the caller's thread – call it from a background executor. [cancel] stops it from any
 * thread: the download then throws [DownloadCancelledException].
 */
class ModelDownloader(private val modelsRoot: File) {

    /** Thrown by [download] after [cancel]. */
    class DownloadCancelledException : IOException("Download cancelled")

    @Volatile
    var isCancelled = false
        private set

    @Volatile
    private var connection: HttpURLConnection? = null

    /** Stops the download: also a read that waits for the network, by closing its connection. */
    fun cancel() {
        isCancelled = true
        connection?.disconnect()
    }

    private fun checkCancelled() {
        if (isCancelled || Thread.currentThread().isInterrupted) throw DownloadCancelledException()
    }

    fun interface Progress {
        fun onProgress(receivedBytes: Long, totalBytes: Long)
    }

    fun download(spec: ModelSpec, progress: Progress) {
        val dir = spec.dir(modelsRoot).apply { mkdirs() }
        val total = spec.files.sumOf { it.sizeBytes ?: 0L }
        var doneBefore = 0L

        for (f in spec.files) {
            checkCancelled()
            val target = File(dir, f.fileName)
            if (target.isFile && (f.sizeBytes == null || target.length() == f.sizeBytes)) {
                doneBefore += target.length()
                progress.onProgress(doneBefore, total)
                continue
            }
            target.delete()
            val part = File(dir, "${f.fileName}.part")
            try {
                fetchVerified(f, part, target, doneBefore, total, progress)
            } catch (e: Exception) {
                // A closed connection fails with its own error: report it as what it is.
                checkCancelled()
                if (!f.optional) throw e
                // The model works without an optional file (the hotwords vocabulary): skip it, the
                // app fetches it again when hotwords need it.
                part.delete()
                continue
            }
            doneBefore += target.length()
        }
        progress.onProgress(total, total)
    }

    private fun fetchVerified(
        f: ModelSpec.ModelFile,
        part: File,
        target: File,
        base: Long,
        total: Long,
        progress: Progress,
    ) {
        fetch(f.url, part) { received -> progress.onProgress(base + received, maxOf(total, base + received)) }
        if (f.sizeBytes != null && part.length() != f.sizeBytes) {
            throw IOException("${f.fileName}: expected ${f.sizeBytes} bytes, got ${part.length()}")
        }
        if (f.sha256 != null) {
            val actual = sha256(part, this::checkCancelled)
            if (actual != f.sha256) {
                part.delete()
                throw IOException("${f.fileName}: checksum mismatch")
            }
        }
        // The last check before the file counts: a cancel during the hash must not install it.
        checkCancelled()
        if (!part.renameTo(target)) throw IOException("Could not move ${part.name} into place")
    }

    private fun fetch(url: String, part: File, onBytes: (Long) -> Unit) {
        var redirects = 0
        var current = URL(url)
        while (true) {
            val offset = if (part.isFile) part.length() else 0L
            val conn = (current.openConnection() as HttpURLConnection).apply {
                connectTimeout = 15_000
                readTimeout = 30_000
                instanceFollowRedirects = false
                if (offset > 0) setRequestProperty("Range", "bytes=$offset-")
            }
            connection = conn
            try {
                checkCancelled()
                when (val code = conn.responseCode) {
                    in 300..399 -> {
                        val location = conn.getHeaderField("Location") ?: throw IOException("Redirect without Location")
                        current = URL(current, location)
                        require(current.protocol == "https") { "Refusing non-https redirect" }
                        if (++redirects > 5) throw IOException("Too many redirects")
                        continue
                    }
                    HttpURLConnection.HTTP_OK, HttpURLConnection.HTTP_PARTIAL -> {
                        // 200 on a Range request means the server ignored it: start over.
                        val append = code == HttpURLConnection.HTTP_PARTIAL && offset > 0
                        var received = if (append) offset else 0L
                        conn.inputStream.use { input ->
                            FileOutputStream(part, append).use { out ->
                                val buf = ByteArray(64 * 1024)
                                var lastReport = 0L
                                while (true) {
                                    checkCancelled()
                                    val n = input.read(buf)
                                    if (n < 0) break
                                    out.write(buf, 0, n)
                                    received += n
                                    if (received - lastReport >= 512 * 1024) {
                                        onBytes(received)
                                        lastReport = received
                                    }
                                }
                            }
                        }
                        onBytes(received)
                        return
                    }
                    416 -> return // Range not satisfiable: the .part file is already complete.
                    else -> throw IOException("HTTP $code for $current")
                }
            } finally {
                connection = null
                conn.disconnect()
            }
        }
    }

    companion object {
        /** SHA-256 of [file]; [check] runs before every block and may throw to stop. */
        fun sha256(file: File, check: () -> Unit = {}): String {
            val md = MessageDigest.getInstance("SHA-256")
            file.inputStream().use { input ->
                val buf = ByteArray(1 shl 16)
                while (true) {
                    check()
                    val n = input.read(buf)
                    if (n < 0) break
                    md.update(buf, 0, n)
                }
            }
            return md.digest().joinToString("") { "%02x".format(it) }
        }
    }
}
