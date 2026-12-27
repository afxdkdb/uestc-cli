#import "Campus.h"
#import <Security/Security.h>
#include <stdlib.h>

// Called on the in-process Node launch thread, before any local web content.
// Only a device-bound wrapping secret lives in the Keychain. No iCloud sync.
void campusPrepareVault(void) {
    unsetenv("CAMPUS_VAULT_SECRET");
    NSDictionary *identity = @{(__bridge id)kSecClass:(__bridge id)kSecClassGenericPassword,
        (__bridge id)kSecAttrAccount:@"campus-vault-v1",
        (__bridge id)kSecAttrService:NSBundle.mainBundle.bundleIdentifier};
    NSMutableDictionary *query = [identity mutableCopy];
    query[(__bridge id)kSecReturnData] = @YES;
    CFTypeRef result = NULL;
    OSStatus status = SecItemCopyMatching((__bridge CFDictionaryRef)query, &result);
    NSData *wrappingKey = CFBridgingRelease(result);
    if (status == errSecItemNotFound) {
        NSMutableData *random = [NSMutableData dataWithLength:32];
        if (SecRandomCopyBytes(kSecRandomDefault, random.length, random.mutableBytes) != errSecSuccess) return;
        NSMutableDictionary *item = [identity mutableCopy];
        item[(__bridge id)kSecAttrAccessible] = (__bridge id)kSecAttrAccessibleWhenUnlockedThisDeviceOnly;
        item[(__bridge id)kSecValueData] = random;
        if (SecItemAdd((__bridge CFDictionaryRef)item, NULL) != errSecSuccess) return;
        wrappingKey = random;
    } else if (status != errSecSuccess) return;
    if (wrappingKey.length == 32) setenv("CAMPUS_VAULT_SECRET", [wrappingKey base64EncodedStringWithOptions:0].UTF8String, 1);
}
