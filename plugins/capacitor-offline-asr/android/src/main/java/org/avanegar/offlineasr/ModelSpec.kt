package org.avanegar.offlineasr

import com.getcapacitor.JSObject
import java.io.File

/** Parsed form of the TypeScript `AsrModelSpec`. */
data class ModelSpec(
    val id: String,
    val type: Type,
    val language: String,
    val files: List<ModelFile>,
) {
    enum class Type(val js: String) {
        NEMO_CTC("nemo_ctc"),
        NEMO_TRANSDUCER("nemo_transducer"),
        WHISPER("whisper"),
    }

    data class ModelFile(
        val role: String,
        val fileName: String,
        val url: String,
        val sha256: String?,
        val sizeBytes: Long?,
    )

    fun dir(modelsRoot: File) = File(modelsRoot, id)

    fun file(modelsRoot: File, role: String): File {
        val f = files.firstOrNull { it.role == role } ?: throw IllegalArgumentException("Model $id has no '$role' file")
        return File(dir(modelsRoot), f.fileName)
    }

    /** All files exist and, where a size is given, are complete. */
    fun isComplete(modelsRoot: File) = files.all { f ->
        val file = File(dir(modelsRoot), f.fileName)
        file.isFile && file.length() > 0 && (f.sizeBytes == null || file.length() == f.sizeBytes)
    }

    companion object {
        private val SAFE_NAME = Regex("^[A-Za-z0-9._-]{1,128}$")

        fun requireSafeName(name: String, what: String): String {
            require(SAFE_NAME.matches(name) && name != "." && name != "..") { "Invalid $what: $name" }
            return name
        }

        private val REQUIRED_ROLES = mapOf(
            Type.NEMO_CTC to setOf("model", "tokens"),
            Type.NEMO_TRANSDUCER to setOf("encoder", "decoder", "joiner", "tokens"),
            Type.WHISPER to setOf("encoder", "decoder", "tokens"),
        )

        fun from(obj: JSObject?): ModelSpec {
            requireNotNull(obj) { "model is missing" }
            val id = requireSafeName(obj.getString("id") ?: "", "model id")
            val typeJs = obj.getString("type") ?: ""
            val type = Type.entries.firstOrNull { it.js == typeJs } ?: throw IllegalArgumentException("Unknown model type: $typeJs")
            val arr = obj.getJSONArray("files")
            val files = (0 until arr.length()).map { i ->
                val f = arr.getJSONObject(i)
                val url = f.getString("url")
                require(url.startsWith("https://")) { "Model URLs must use https: $url" }
                ModelFile(
                    role = f.getString("role"),
                    fileName = requireSafeName(f.getString("fileName"), "file name"),
                    url = url,
                    sha256 = f.optString("sha256").ifBlank { null }?.lowercase(),
                    sizeBytes = if (f.has("sizeBytes")) f.getLong("sizeBytes") else null,
                )
            }
            val missing = REQUIRED_ROLES.getValue(type) - files.map { it.role }.toSet()
            require(missing.isEmpty()) { "Model $id (${type.js}) is missing files: $missing" }
            return ModelSpec(id, type, obj.getString("language") ?: "fa", files)
        }
    }
}
