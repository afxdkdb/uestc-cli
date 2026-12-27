package io.github.uestccli.campus;

import android.content.Context;
import java.io.*;
import java.nio.file.Files;
import java.util.concurrent.CompletableFuture;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.json.JSONObject;

/** One Node instance per application process, including when the Activity is recreated. */
final class Engine {
    private static CompletableFuture<Engine> instance;
    final String base;
    private String cookie;

    // After sign-in WebView holds a rotated HttpOnly cookie. Never restore the old value.
    synchronized String takeInitialCookie() {
        String initial = cookie;
        cookie = null;
        return initial;
    }
    private static native int run(String root);

    private Engine(JSONObject value) throws Exception {
        base = value.getString("base");
        cookie = value.getString("cookie");
        if (!base.matches("http://127[.]0[.]0[.]1:[0-9]{1,5}") ||
                !cookie.matches("uestc_ui_token=[a-f0-9]{48}; HttpOnly; SameSite=Strict; Path=/"))
            throw new IOException("Invalid local session");
    }

    static synchronized CompletableFuture<Engine> start(Context context) {
        if (instance == null) {
            Context app = context.getApplicationContext();
            instance = CompletableFuture.supplyAsync(() -> {
                try {
                    return launch(app);
                } catch (Exception | LinkageError e) {
                    throw new IllegalStateException("Campus engine unavailable", e);
                }
            });
        }
        return instance;
    }

    private static Engine launch(Context app) throws Exception {
        File root = app.getNoBackupFilesDir();
        File ready = new File(root, "ready");
        Files.deleteIfExists(ready.toPath());
        install(app, new File(root, "runtime"));
        System.loadLibrary("campus");
        Thread node = new Thread(null, () -> run(root.getAbsolutePath()), "CampusNode", 8 * 1024 * 1024);
        DeviceVault.prepare(app);
        node.start();
        for (int tries = 0; tries < 600; tries++) {
            if (ready.isFile()) {
                String message = new String(Files.readAllBytes(ready.toPath()), "UTF-8");
                Files.deleteIfExists(ready.toPath());
                return new Engine(new JSONObject(message));
            }
            if (!node.isAlive()) break;
            Thread.sleep(50);
        }
        throw new IOException("Startup timeout");
    }

    private static void install(Context app, File dir) throws IOException {
        String prefix = dir.getCanonicalPath() + File.separator;
        try (ZipInputStream in = new ZipInputStream(app.getAssets().open("runtime.zip"))) {
            ZipEntry item;
            while ((item = in.getNextEntry()) != null) {
                File target = new File(dir, item.getName());
                if (item.isDirectory() || !target.getCanonicalPath().startsWith(prefix))
                    throw new IOException("Invalid application asset");
                File parent = target.getParentFile();
                if (!parent.isDirectory() && !parent.mkdirs()) throw new IOException("Storage unavailable");
                try (FileOutputStream out = new FileOutputStream(target)) {
                    byte[] buf = new byte[16384];
                    int count;
                    while ((count = in.read(buf)) != -1) out.write(buf, 0, count);
                }
            }
        }
    }
}
