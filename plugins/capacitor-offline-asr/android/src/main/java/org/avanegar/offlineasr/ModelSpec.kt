package org.avanegar.offlineasr

import com.getcapacitor.JSObject
import java.io.File

/** Parsed form of the TypeScript `AsrModelSpec`. */
data class ModelSpec(
    val id: String,
    val type: Type,
    val language: String,
    val files: List<ModelFile>,
    /** Normalized terms to favour (transducer with a `bpeVocab` file only); empty for none. */
    val hotwords: List<String> = emptyList(),
    val hotwordsScore: Float = DEFAULT_HOTWORDS_SCORE,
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
    ) {
        /** The model works without it: the BPE vocabulary only serves hotwords. */
        val optional: Boolean get() = role == "bpeVocab"
    }

    fun dir(modelsRoot: File) = File(modelsRoot, id)

    fun file(modelsRoot: File, role: String): File {
        val f = files.firstOrNull { it.role == role } ?: throw IllegalArgumentException("Model $id has no '$role' file")
        return File(dir(modelsRoot), f.fileName)
    }

    /** All files exist and, where a size is given, are complete. */
    /** All required files are there; optional ones (the hotwords vocabulary) may be missing. */
    fun isComplete(modelsRoot: File) = files.filterNot { it.optional }.all { it.isPresent(modelsRoot) }

    /** Every optional file is there with its exact size: hotwords can use the vocabulary. */
    fun optionalComplete(modelsRoot: File) = files.filter { it.optional }.all { it.isPresent(modelsRoot) }

    private fun ModelFile.isPresent(modelsRoot: File): Boolean {
        val file = File(dir(modelsRoot), fileName)
        return file.isFile && file.length() > 0 && (sizeBytes == null || file.length() == sizeBytes)
    }

    /** Hotwords apply: a transducer with its BPE vocabulary on the device and at least one term. */
    fun usesHotwords(modelsRoot: File): Boolean =
        type == Type.NEMO_TRANSDUCER &&
            hotwords.isNotEmpty() &&
            files.any { it.role == "bpeVocab" && it.isPresent(modelsRoot) }

    companion object {
        const val DEFAULT_HOTWORDS_SCORE = 4f
        private const val MAX_HOTWORDS = 200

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
            val hotwordsJs = obj.optJSONArray("hotwords")
            // One term per line in the hotwords file: line breaks inside a term would split it.
            val hotwords = (0 until (hotwordsJs?.length() ?: 0))
                .map { hotwordsJs!!.getString(it).replace(Regex("\\s+"), " ").trim() }
                .filter { it.isNotEmpty() }
                .distinct()
                .take(MAX_HOTWORDS)
            val score = obj.optDouble("hotwordsScore", DEFAULT_HOTWORDS_SCORE.toDouble())
                .toFloat()
                .takeIf { it.isFinite() && it > 0f } ?: DEFAULT_HOTWORDS_SCORE
            return ModelSpec(id, type, obj.getString("language") ?: "fa", files, hotwords, score)
        }
    }
}
