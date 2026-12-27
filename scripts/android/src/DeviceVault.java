package io.github.uestccli.campus;

import android.content.*;
import android.security.keystore.*;
import android.system.Os;
import android.util.Base64;
import java.security.KeyStore;
import java.security.SecureRandom;
import java.util.Arrays;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;

/** Protect a random local wrapping secret, not the provider API key, with Android Keystore. */
final class DeviceVault {
    private static final String ALIAS = "campus-vault-v1";

    static void prepare(Context app) {
        byte[] wrappingKey = null;
        try {
            Os.unsetenv("CAMPUS_VAULT_SECRET");
            SharedPreferences prefs = app.getSharedPreferences(ALIAS, Context.MODE_PRIVATE);
            KeyStore keys = KeyStore.getInstance("AndroidKeyStore");
            keys.load(null);
            String saved = prefs.getString("wrapped", null);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            if (saved != null) {
                byte[] data = Base64.decode(saved, Base64.NO_WRAP);
                if (data.length != 60) return;
                cipher.init(Cipher.DECRYPT_MODE, keys.getKey(ALIAS,null), new GCMParameterSpec(128, data, 0, 12));
                wrappingKey = cipher.doFinal(data, 12, 48);
            } else {
                KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
                generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT |
                        KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build());
                cipher.init(Cipher.ENCRYPT_MODE, generator.generateKey());
                wrappingKey = new byte[32];
                new SecureRandom().nextBytes(wrappingKey);
                byte[] encoded = cipher.doFinal(wrappingKey);
                if (cipher.getIV().length != 12 || encoded.length != 48) return;
                byte[] wrapped = Arrays.copyOf(cipher.getIV(), 60);
                System.arraycopy(encoded, 0, wrapped, 12, 48);
                if (!prefs.edit().putString("wrapped", Base64.encodeToString(wrapped, Base64.NO_WRAP)).commit()) return;
            }
            if (wrappingKey.length == 32) Os.setenv("CAMPUS_VAULT_SECRET", Base64.encodeToString(wrappingKey, Base64.NO_WRAP), true);
        } catch (Exception ignored) {
            // Never substitute a plaintext file or overwrite a value we could not unwrap.
        } finally { if (wrappingKey != null) Arrays.fill(wrappingKey, (byte)0); }
    }
}
