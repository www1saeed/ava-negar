package org.avanegar.offlineasr

import org.junit.Assert.assertEquals
import org.junit.Test

class PieceTest {
    @Test
    fun `joins the pieces so that each one starts a word`() {
        val result = SherpaEngine.Result(
            listOf(
                SherpaEngine.Piece("یک", listOf("ی", "ک"), listOf(10, 20)),
                SherpaEngine.Piece("دو", listOf("دو"), listOf(30)),
            ),
            audioSamples = 1,
        )
        assertEquals("یک دو", result.text)
        assertEquals(listOf(" ی", "ک", " دو"), result.tokens)
        assertEquals(listOf(10, 20, 30), result.times)
    }
}
