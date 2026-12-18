#include <jni.h>
#include <cstdlib>
#include <cstring>
#include <node.h>

// Node reads/writes the argv area as one contiguous buffer for the process title.
extern "C" JNIEXPORT jint JNICALL
Java_io_github_uestccli_campus_Engine_run(JNIEnv* env, jclass, jstring root) {
    const char* dir = env->GetStringUTFChars(root, nullptr);
    if (!dir) return -1;
    setenv("HOME", dir, 1);
    setenv("TMPDIR", dir, 1);
    size_t length = strlen(dir) + sizeof("/runtime/main.mjs");
    char* memory = new char[5 + length];
    memcpy(memory, "node", 5);
    snprintf(memory + 5, length, "%s/runtime/main.mjs", dir);
    env->ReleaseStringUTFChars(root, dir);
    char* args[] = {memory, memory + 5, nullptr};
    int status = node::Start(2, args);
    delete[] memory;
    return status;
}
