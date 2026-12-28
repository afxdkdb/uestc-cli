package io.github.uestccli.campus;

import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.util.Base64;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.concurrent.CompletableFuture;

/** Only user-selected content URIs. No storage permission and no general-purpose JS interface. */
final class Documents extends WebChromeClient {
    private static final int OPEN = 10, SAVE = 11;
    private final Activity activity;
    private WebMessagePort port;
    private ValueCallback<Uri[]> picker;
    private byte[] pending;

    Documents(Activity activity) { this.activity = activity; }

    void connect(WebView web, Uri origin) {
        if (port != null) port.close();
        WebMessagePort[] pair = web.createWebMessageChannel();
        port = pair[0];
        port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort sender, WebMessage message) {
                if (sender == port && pending == null) save(message.getData());
            }
        });
        web.postWebMessage(new WebMessage("campus-save", new WebMessagePort[] { pair[1] }), origin);
    }

    private void save(String message) {
        if (message == null || message.length() > 12 * 1024 * 1024) { toast("文件过大"); return; }
        int separator = message.indexOf('\n');
        if (separator < 1 || separator > 128) return;
        String name = message.substring(0, separator);
        if (!name.matches("[\\p{L}0-9_-]+[.](ics|json|csv|png|xlsx|pdf|md|docx)")) return;
        String mime = android.webkit.MimeTypeMap.getSingleton()
                .getMimeTypeFromExtension(name.substring(name.lastIndexOf('.') + 1));
        if (name.endsWith(".md")) mime = "text/markdown";
        if (name.endsWith(".docx")) mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        try {
            pending = Base64.decode(message.substring(separator + 1), Base64.NO_WRAP);
            activity.startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType(mime == null ? "application/octet-stream" : mime)
                    .putExtra(Intent.EXTRA_TITLE, name), SAVE);
        } catch (RuntimeException e) {
            pending = null;
            toast("无法打开系统文件保存窗口");
        }
    }

    @Override public boolean onShowFileChooser(WebView web, ValueCallback<Uri[]> result, FileChooserParams params) {
        if (picker != null) picker.onReceiveValue(null);
        picker = result;
        try {
            activity.startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), OPEN);
        } catch (ActivityNotFoundException e) {
            picker = null;
            result.onReceiveValue(null);
        }
        return true;
    }

    void result(int request, Uri uri) {
        boolean valid = uri != null && "content".equals(uri.getScheme());
        if (request == OPEN && picker != null) {
            picker.onReceiveValue(valid ? new Uri[]{uri} : null);
            picker = null;
        } else if (request == SAVE) {
            byte[] data = pending;
            pending = null;
            if (!valid || data == null) return;
            CompletableFuture.runAsync(() -> {
                try (OutputStream out = activity.getContentResolver().openOutputStream(uri, "wt")) {
                    if (out == null) throw new IOException();
                    out.write(data);
                } catch (IOException | RuntimeException e) {
                    activity.runOnUiThread(() -> toast("保存失败，请重新选择位置"));
                    return;
                }
                activity.runOnUiThread(() -> toast("文件已保存"));
            });
        }
    }

    private void toast(String text) { Toast.makeText(activity, text, Toast.LENGTH_SHORT).show(); }

    void close() {
        if (picker != null) picker.onReceiveValue(null);
        picker = null;
        pending = null;
        if (port != null) port.close();
        port = null;
    }
}
