package io.github.uestccli.campus;

import android.app.Service;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.webkit.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.function.Consumer;
import org.json.JSONObject;

/** Short-lived job bound only by this app. Uses the same school process as the visible login. */
public final class SchoolService extends Service {
    private static boolean initialized;
    private WebView web;
    private ResultReceiver receiver;
    private boolean started;

    static void initProfile() {
        if (!initialized) {
            WebView.setDataDirectorySuffix("school");
            initialized = true;
        }
    }

    static boolean verifiedPage(String url) {
        if (url == null) return false;
        Uri uri = Uri.parse(url);
        String path = uri.getPath();
        return "https".equals(uri.getScheme()) && SchoolActivity.EAMS.equals(uri.getEncodedAuthority()) &&
            ("/eams/home.action".equals(path) || "/eams/courseTableForStd.action".equals(path) ||
             "/eams/stdExamTable.action".equals(path));
    }

    // One result on an origin-scoped message channel. No JavaScript interface or cookie access.
    static void read(WebView view, String term, Consumer<String> callback) {
        if (term == null || !term.matches("20[0-9]{2}-20[0-9]{2}-[12]") || !verifiedPage(view.getUrl())) {
            callback.accept("verify");
            return;
        }
        StringBuilder source = new StringBuilder();
        try (BufferedReader in = new BufferedReader(new InputStreamReader(
                view.getContext().getAssets().open("sync-school.js"), StandardCharsets.UTF_8))) {
            for (String s; (s = in.readLine()) != null;) source.append(s).append('\n');
        } catch (IOException e) { callback.accept("format"); return; }
        String setup = "(()=>{if(location.origin!=='https://" + SchoolActivity.EAMS + "')return false;" +
            "window.addEventListener('message',function receive(e){" +
            "if(e.source||e.data!=='school-pair'||e.ports.length!==1)return;" +
            "window.removeEventListener('message',receive);const port=e.ports[0];(" + source +
            ")(" + JSONObject.quote(term) + ").then(data=>port.postMessage(JSON.stringify(data)))" +
            ".catch(err=>port.postMessage(['identity','denied','verify','term','format'].includes(err.message)" +
            "?err.message:'network'));});return true})()";
        view.evaluateJavascript(setup, ok -> {
            if (!"true".equals(ok) || !verifiedPage(view.getUrl())) { callback.accept("verify"); return; }
            WebMessagePort[] pair = view.createWebMessageChannel();
            pair[0].setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                @Override public void onMessage(WebMessagePort p, WebMessage msg) {
                    p.close();
                    String data = msg.getData();
                    callback.accept(data != null && data.length() <= 160000 && verifiedPage(view.getUrl()) ? data : "format");
                }
            });
            view.postWebMessage(new WebMessage("school-pair", new WebMessagePort[]{pair[1]}),
                    Uri.parse("https://" + SchoolActivity.EAMS));
        });
    }

    @Override public IBinder onBind(Intent intent) {
        receiver = intent.getParcelableExtra("result");
        String account = intent.getStringExtra("account"), term = intent.getStringExtra("term");
        IBinder binder = new Binder();
        if (account == null || !account.equals(getSharedPreferences("school-view", MODE_PRIVATE).getString("account", null))) {
            complete("verify");
            return binder;
        }
        initProfile();
        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (r.isForMainFrame() && !verifiedPage(r.getUrl().toString())) {
                    complete("verify");
                    return true;
                }
                return !SchoolActivity.allowed(r.getUrl(), r.isForMainFrame());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                if (SchoolActivity.allowed(r.getUrl(), r.isForMainFrame())) return null;
                return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageFinished(WebView v, String url) {
                if (started || receiver == null || !url.equals(v.getUrl())) return;
                started = true;
                if (!verifiedPage(url)) complete("verify");
                else read(v, term, SchoolService.this::complete);
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) complete("network");
            }
            @Override public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse e) {
                if (r.isForMainFrame()) complete(e.getStatusCode() == 403 ? "denied" : "network");
            }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                complete("network");
                return true;
            }
        });
        web.loadUrl(SchoolActivity.BASE + "home.action");
        return binder;
    }

    private void complete(String result) {
        if (receiver == null) return;
        Bundle data = new Bundle();
        data.putString("pair", result);
        receiver.send(0, data);
        receiver = null;
    }

    @Override public void onDestroy() {
        receiver = null;
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
