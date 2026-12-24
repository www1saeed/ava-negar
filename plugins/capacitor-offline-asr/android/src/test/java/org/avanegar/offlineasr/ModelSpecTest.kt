package org.avanegar.offlineasr

import com.getcapacitor.JSObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class ModelSpecTest {
    @get:Rule val folder = TemporaryFolder()

    private fun file(role: String, name: String = "$role.onnx", url: String = "https://example.org/$name", size: Int? = 3) =
        """{"role":"$role","fileName":"$name","url":"$url"${if (size != null) ""","sizeBytes":$size""" else ""}}"""

    private fun spec(id: String = "shenava", type: String = "nemo_ctc", files: List<String> = listOf(file("model"), file("tokens")), more: String = "") =
        ModelSpec.from(JSObject("""{"id":"$id","type":"$type","files":[${files.joinToString(",")}]$more}"""))

    private fun refused(block: () -> Unit) {
        assertThrows(IllegalArgumentException::class.java) { block() }
    }

    @Test
    fun `reads a model with its defaults`() {
        val spec = spec()
        assertEquals(ModelSpec.Type.NEMO_CTC, spec.type)
        assertEquals("fa", spec.language)
        assertEquals(listOf("model.onnx", "tokens.onnx"), spec.files.map { it.fileName })
        assertTrue(spec.hotwords.isEmpty())
    }

    @Test
    fun `refuses names that could leave the model folder`() {
        for (bad in listOf("..", ".", "", "a/b", "..\\\\x", "a b", "x".repeat(129))) {
            refused { spec(id = bad) }
            refused { spec(files = listOf(file("model", name = bad, url = "https://example.org/x"), file("tokens"))) }
        }
    }

    @Test
    fun `loads over https only`() {
        for (url in listOf("http://example.org/m", "file:///m", "HTTPS.example.org")) {
            refused { spec(files = listOf(file("model", url = url), file("tokens"))) }
        }
    }

    @Test
    fun `refuses an unknown type and missing files`() {
        refused { spec(type = "other") }
        refused { spec(files = listOf(file("model"))) }
        refused { spec(type = "nemo_transducer") }
        refused { ModelSpec.from(null) }
    }

    @Test
    fun `cleans up hotwords and ignores a score that makes no sense`() {
        val spec = spec(more = ""","hotwords":["  a\nb ","","a b","c"],"hotwordsScore":-1""")
        assertEquals(listOf("a b", "c"), spec.hotwords)
        assertEquals(ModelSpec.DEFAULT_HOTWORDS_SCORE, spec.hotwordsScore, 0f)
    }

    @Test
    fun `is complete with every required file in full size`() {
        val roles = listOf("encoder", "decoder", "joiner", "tokens", "bpeVocab")
        val spec = spec(type = "nemo_transducer", files = roles.map { file(it) }, more = ""","hotwords":["x"]""")
        val dir = File(folder.root, "shenava").apply { mkdirs() }
        for (role in roles.take(3)) File(dir, "$role.onnx").writeText("abc")
        File(dir, "tokens.onnx").writeText("ab")
        assertFalse("a file is too short", spec.isComplete(folder.root))
        File(dir, "tokens.onnx").writeText("abc")
        assertTrue(spec.isComplete(folder.root))
        assertFalse("the vocabulary is still missing", spec.usesHotwords(folder.root))
        File(dir, "bpeVocab.onnx").writeText("abc")
        assertTrue(spec.usesHotwords(folder.root) && spec.optionalComplete(folder.root))
    }
}
