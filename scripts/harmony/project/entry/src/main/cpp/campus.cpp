#include <napi/native_api.h>
#include <atomic>
#include <cstdlib>
#include <cstring>
#include <pthread.h>
#include <string>
#include <unistd.h>
#include <vector>

namespace node { int Start(int, char**); }

namespace {
std::string root;
std::atomic<bool> started{false};
std::atomic<bool> exited{false};

void* Run(void*) {
    // libuv expects the process title arguments in one contiguous allocation.
    std::string script = root + "/runtime/main.mjs";
    const char* values[] = {"node", script.c_str(), root.c_str(), "harmony"};
    std::vector<char> memory;
    for (const char* value : values) {
        memory.insert(memory.end(), value, value + strlen(value) + 1);
    }
    constexpr size_t count = sizeof(values) / sizeof(values[0]);
    char* argv[count + 1] = {};
    char* p = memory.data();
    for (size_t i = 0; i < count; ++i) {
        argv[i] = p;
        p += strlen(values[i]) + 1;
    }
    node::Start(count, argv);
    unsetenv("CAMPUS_VAULT_SECRET");
    exited = true;
    return nullptr;
}

bool Launch(napi_env env, napi_callback_info info) {
    if (started) return !exited;
    napi_value args[2];
    size_t count = 2;
    char path[1024] = {}, secret[46] = {};
    size_t n = 0;
    if (napi_get_cb_info(env, info, &count, args, nullptr, nullptr) != napi_ok || count != 2 ||
        napi_get_value_string_utf8(env, args[0], path, sizeof(path), &n) != napi_ok ||
        !n || n >= sizeof(path) - 1 || path[0] != '/' ||
        napi_get_value_string_utf8(env, args[1], secret, sizeof(secret), &n) != napi_ok ||
        (n != 0 && n != 44)) return false;
    if (started.exchange(true)) return !exited;
    root = path;
    // An ability can be recreated in the same process. Only a cold boot
    // discards the previous process's ready marker and starts a new engine.
    unlink((root + "/ready").c_str());
    setenv("HOME", path, 1);
    setenv("TMPDIR", path, 1);
    if (n == 44) setenv("CAMPUS_VAULT_SECRET", secret, 1);
    else unsetenv("CAMPUS_VAULT_SECRET");
    pthread_attr_t attr;
    pthread_attr_init(&attr);
    pthread_attr_setstacksize(&attr, 8 * 1024 * 1024);
    pthread_attr_setdetachstate(&attr, PTHREAD_CREATE_DETACHED);
    pthread_t worker;
    const int status = pthread_create(&worker, &attr, Run, nullptr);
    pthread_attr_destroy(&attr);
    if (status) {
        unsetenv("CAMPUS_VAULT_SECRET");
        started = false;
        return false;
    }
    return true;
}

napi_value Start(napi_env env, napi_callback_info info) {
    napi_value result;
    napi_get_boolean(env, Launch(env, info), &result);
    return result;
}

napi_value Init(napi_env env, napi_value exports) {
    napi_property_descriptor method = {"start", nullptr, Start, nullptr, nullptr, nullptr, napi_default, nullptr};
    napi_define_properties(env, exports, 1, &method);
    return exports;
}

napi_module binding = {1, 0, nullptr, Init, "campus", nullptr, {0}};
}

extern "C" __attribute__((constructor)) void RegisterCampus() {
    napi_module_register(&binding);
}
