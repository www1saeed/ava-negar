// JNI glue for org.avanegar.offlineasr.NativeAsr.
// TODO(#8): replace the stubs with whisper.cpp calls (sketch in the comments).

#include <jni.h>
#include <android/log.h>
#include <string>

#define LOG_TAG "OfflineAsr"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, LOG_TAG, __VA_ARGS__)

// #include "whisper.h"

extern "C" JNIEXPORT jlong JNICALL
Java_org_avanegar_offlineasr_NativeAsr_initContext(JNIEnv *env, jobject, jstring modelPath) {
    const char *path = env->GetStringUTFChars(modelPath, nullptr);
    LOGI("initContext(%s) – stub", path);
    // whisper_context_params cparams = whisper_context_default_params();
    // whisper_context *ctx = whisper_init_from_file_with_params(path, cparams);
    env->ReleaseStringUTFChars(modelPath, path);
    return 0;  // return reinterpret_cast<jlong>(ctx);
}

extern "C" JNIEXPORT jstring JNICALL
Java_org_avanegar_offlineasr_NativeAsr_transcribe(JNIEnv *env, jobject, jlong context,
                                                  jfloatArray samples, jstring language, jint threads) {
    // auto *ctx = reinterpret_cast<whisper_context *>(context);
    // whisper_full_params p = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    // p.language = "fa"; p.translate = false; p.n_threads = threads; p.print_progress = false;
    // jfloat *data = env->GetFloatArrayElements(samples, nullptr);
    // whisper_full(ctx, p, data, env->GetArrayLength(samples));
    // std::string text; for (int i = 0; i < whisper_full_n_segments(ctx); ++i) text += whisper_full_get_segment_text(ctx, i);
    // env->ReleaseFloatArrayElements(samples, data, JNI_ABORT);
    (void)context; (void)samples; (void)language; (void)threads;
    return env->NewStringUTF("");
}

extern "C" JNIEXPORT void JNICALL
Java_org_avanegar_offlineasr_NativeAsr_freeContext(JNIEnv *, jobject, jlong context) {
    // whisper_free(reinterpret_cast<whisper_context *>(context));
    (void)context;
}
