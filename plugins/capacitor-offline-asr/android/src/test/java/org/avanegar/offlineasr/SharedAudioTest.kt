package org.avanegar.offlineasr

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SharedAudioTest {
    private fun foreign(scheme: String?, authority: String?) =
        OfflineAsrPlugin.isForeign(scheme, authority, "org.avanegar.app")

    @Test
    fun `takes only what another app provides`() {
        assertTrue(foreign("content", "media"))
        assertTrue(foreign("content", "10@media"))
        assertFalse(foreign("file", null))
        assertFalse(foreign("content", null))
        assertFalse(foreign("content", "org.avanegar.app.fileprovider"))
        assertFalse(foreign("content", "0@org.avanegar.app.fileprovider"))
    }
}
