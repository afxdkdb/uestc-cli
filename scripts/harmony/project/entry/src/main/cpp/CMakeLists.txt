cmake_minimum_required(VERSION 3.5)
project(campus)
set(CMAKE_CXX_STANDARD 17)
add_library(node SHARED IMPORTED)
set_target_properties(node PROPERTIES IMPORTED_LOCATION "${CMAKE_CURRENT_SOURCE_DIR}/vendor/${OHOS_ARCH}/libnode.so")
add_library(campus SHARED campus.cpp)
# ArkTS bindings must resolve against the system N-API, before libnode.
target_link_libraries(campus PUBLIC libace_napi.z.so node)
