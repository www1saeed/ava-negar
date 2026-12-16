cmake_minimum_required(VERSION 3.22.1)
project(offline_asr LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)

# TODO(#8): whisper.cpp as a git submodule:
#   git submodule add https://github.com/ggml-org/whisper.cpp plugins/capacitor-offline-asr/android/src/main/cpp/whisper.cpp
# set(WHISPER_BUILD_TESTS OFF CACHE BOOL "" FORCE)
# set(WHISPER_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
# add_subdirectory(whisper.cpp)

add_library(offline_asr SHARED offline_asr_jni.cpp)

find_library(log-lib log)
target_link_libraries(offline_asr ${log-lib})
# TODO(#8): target_link_libraries(offline_asr whisper)

# Release builds: optimize for speed, inference is CPU-bound.
target_compile_options(offline_asr PRIVATE $<$<CONFIG:Release>:-O3>)
