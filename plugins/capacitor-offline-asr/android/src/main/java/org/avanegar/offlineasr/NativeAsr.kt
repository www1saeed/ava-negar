package org.avanegar.offlineasr

/**
 * JNI bridge to the native recognizer (src/main/cpp/offline_asr_jni.cpp).
 *
 * TODO(#8): decide the engine and enable externalNativeBuild in build.gradle.
 *  - whisper.cpp: add it as a git submodule under src/main/cpp/whisper.cpp, link it in CMakeLists.txt
 *  - sherpa-onnx: alternatively use its prebuilt Android AAR and delete this JNI layer
 */
internal object NativeAsr {
    @Volatile
    private var loaded = false

    fun ensureLoaded() {
        if (!loaded) {
            System.loadLibrary("offline_asr")
            loaded = true
        }
    }

    /** Loads the model and returns an opaque context handle (0 on failure). */
    external fun initContext(modelPath: String): Long

    /** Runs inference on 16 kHz mono samples in [-1, 1]. */
    external fun transcribe(context: Long, samples: FloatArray, language: String, threads: Int): String

    external fun freeContext(context: Long)
}
