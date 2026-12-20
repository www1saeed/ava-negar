package org.avanegar.offlineasr

import android.content.Context
import android.net.Uri
import android.provider.DocumentsContract
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.io.InputStream
import java.security.MessageDigest

/**
 * Offline install: copies a model's files from a folder the user picked (SAF tree URI) or from a
 * plain directory into `<modelsRoot>/<id>/`. Every file is checked against the spec's size and
 * SHA-256 in a staging folder; the model folder changes only after all files passed.
 */
class ModelImporter(private val context: Context, private val modelsRoot: File) {

    fun interface Source {
        /** Opens the file with this exact name in the source folder, or null if it is missing. */
        fun open(fileName: String): InputStream?
    }

    fun import(spec: ModelSpec, source: Source, progress: ModelDownloader.Progress) {
        // Check all files exist first, so a wrong folder fails fast without copying anything.
        val present = spec.files.filter { f -> source.open(f.fileName)?.use { true } == true }
        val missing = spec.files.filter { it !in present && !it.optional }.map { it.fileName }
        if (missing.isNotEmpty()) throw FileNotFoundException("MISSING_FILES: ${missing.joinToString()}")
        // An optional file (the hotwords vocabulary) not in the folder is simply not imported.
        val files = present.toMutableList()

        // Copy everything into a staging folder next to the models; the model folder is only
        // touched once every file passed size and SHA-256. A failure leaves no partial model and
        // keeps an already installed one intact.
        val staging = File(modelsRoot, ".import-${spec.id}").apply { deleteRecursively(); mkdirs() }
        try {
            val total = files.sumOf { it.sizeBytes ?: 0L }
            var done = 0L
            for (f in files.toList()) {
                val out = File(staging, f.fileName)
                try {
                    done += copyVerified(f, source, out, done, total, progress)
                } catch (e: IOException) {
                    if (!f.optional) throw e
                    // A wrong optional file (another vocabulary) is left out; hotwords fetch the
                    // right one later.
                    out.delete()
                    files.remove(f)
                }
            }
            val dir = spec.dir(modelsRoot).apply { mkdirs() }
            for (f in files) {
                val target = File(dir, f.fileName).apply { delete() }
                if (!File(staging, f.fileName).renameTo(target)) {
                    throw IOException("Could not move ${f.fileName} into place")
                }
            }
            progress.onProgress(total, total)
        } finally {
            staging.deleteRecursively()
        }
    }

    private fun copyVerified(
        f: ModelSpec.ModelFile,
        source: Source,
        out: File,
        base: Long,
        total: Long,
        progress: ModelDownloader.Progress,
    ): Long {
        val md = MessageDigest.getInstance("SHA-256")
        var copied = 0L
        (source.open(f.fileName) ?: throw FileNotFoundException("MISSING_FILES: ${f.fileName}")).use { input ->
            out.outputStream().use { stream ->
                val buf = ByteArray(1 shl 16)
                while (true) {
                    val n = input.read(buf)
                    if (n < 0) break
                    stream.write(buf, 0, n)
                    md.update(buf, 0, n)
                    copied += n
                    if (f.sizeBytes != null && copied > f.sizeBytes) break
                    progress.onProgress(base + copied, maxOf(total, base + copied))
                }
            }
        }
        val actual = md.digest().joinToString("") { "%02x".format(it) }
        if ((f.sizeBytes != null && copied != f.sizeBytes) || (f.sha256 != null && actual != f.sha256)) {
            throw IOException("CHECKSUM_MISMATCH: ${f.fileName}")
        }
        return copied
    }

    /** A folder chosen with ACTION_OPEN_DOCUMENT_TREE. */
    fun treeSource(treeUri: Uri): Source {
        val resolver = context.contentResolver
        val children = DocumentsContract.buildChildDocumentsUriUsingTree(
            treeUri, DocumentsContract.getTreeDocumentId(treeUri),
        )
        val byName = HashMap<String, Uri>()
        resolver.query(
            children,
            arrayOf(DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME),
            null, null, null,
        )?.use { c ->
            while (c.moveToNext()) {
                byName[c.getString(1)] = DocumentsContract.buildDocumentUriUsingTree(treeUri, c.getString(0))
            }
        }
        return Source { name -> byName[name]?.let { resolver.openInputStream(it) } }
    }

    /** A plain directory path (e.g. for tests or adb-pushed files in app storage). */
    fun directorySource(dir: File): Source =
        Source { name -> File(dir, name).takeIf { it.isFile }?.inputStream() }
}
