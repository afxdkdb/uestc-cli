package io.github.uestccli.campus;

import android.app.Activity;
import android.content.*;
import android.graphics.Bitmap;
import android.graphics.Insets;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.JSONTokener;

/** A separate WebView profile for the school's own pages. No JS bridge is installed here. */
public final class SchoolActivity extends Activity {
    static final String EAMS = "eams.uestc.edu.cn";
    static final String BASE = "https://" + EAMS + "/eams/";
    private boolean syncing, automatic;
    private WebView web;
    private TextView address, hint;
    private Button read;
    private String script, guide;
    private int navigation;

    static boolean allowed(Uri uri, boolean main) {
        if (uri == null || !"https".equals(uri.getScheme())) return false;
        String host = uri.getEncodedAuthority();
        return EAMS.equals(host) || "idas.uestc.edu.cn".equals(host) ||
            (!main && host != null && host.matches("[a-zA-Z0-9.-]+[.]uestc[.]edu[.]cn"));
    }

    private boolean academicPage() {
        if (web.getUrl() == null) return false;
        Uri url = Uri.parse(web.getUrl());
        return allowed(url, true) && EAMS.equals(url.getHost()) && url.getPath() != null
            && url.getPath().startsWith("/eams/");
    }

    private Button button(String caption, View.OnClickListener listener) {
        Button b = new Button(this);
        b.setText(caption);
        b.setTextSize(14);
        b.setTextColor(0xff513fc3);
        b.setBackgroundColor(0xffefecff);
        b.setOnClickListener(listener);
        return b;
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        final String account = getIntent().getStringExtra("account");
        String kind = getIntent().getStringExtra("kind");
        if (Build.VERSION.SDK_INT < 28 || account == null || kind == null ||
                !kind.matches("sync|schedule|[1-4]")) { finish(); return; }
        SchoolService.initProfile();
        automatic = "sync".equals(kind);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        getWindow().setStatusBarColor(0xfff5f6fc);
        boolean schedule = automatic || "schedule".equals(kind);
        String label = schedule ? "课表" : "考表";
        guide = "请在学校页面完成验证，打开「课程管理 → 我的" + (schedule ? "课表」，选择本学期全部周次。" :
            "考试」，选择本学期" + new String[]{"期末考试","期中考试","补考","缓考"}[Integer.parseInt(kind)-1] + "。");
        if (automatic) guide = "请完成学校验证。进入教务首页后自动同步本学期课表和考表，请勿切换账号。";
        try (BufferedReader input = new BufferedReader(new InputStreamReader(
                getAssets().open("read-table.js"), StandardCharsets.UTF_8))) {
            StringBuilder source = new StringBuilder();
            for (String s; (s = input.readLine()) != null;) source.append(s).append('\n');
            script = "(" + source + ")(" + schedule + ")";
        } catch (IOException e) { finish(); return; }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(0xfff5f6fc);
        if (Build.VERSION.SDK_INT >= 35) root.setOnApplyWindowInsetsListener((v, insets) -> {
            Insets p = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            v.setPadding(p.left, p.top, p.right, p.bottom);
            return WindowInsets.CONSUMED;
        });
        setContentView(root);
        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.addView(button("关闭", v -> finish()));
        address = new TextView(this);
        address.setGravity(Gravity.CENTER);
        address.setTextColor(0xff233154);
        bar.addView(address, new LinearLayout.LayoutParams(0, -2, 1));
        read = button(automatic ? "继续同步" : "读取" + label, v -> readTable());
        read.setEnabled(false);
        bar.addView(read);
        root.addView(bar);
        int px = Math.round(12 * getResources().getDisplayMetrics().density);
        hint = new TextView(this);
        hint.setTextColor(0xff475577);
        hint.setPadding(px, px, px, px);
        hint.setText(automatic ? guide : guide + " 显示完整表格后点右上角读取并核对。");
        root.addView(hint);

        web = new WebView(this);
        root.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                // Some duplicate-login notices still link to the old HTTP entry.
                if (r.isForMainFrame() && r.hasGesture() &&
                        "http://eams.uestc.edu.cn/eams/login.action".equals(r.getUrl().toString())) {
                    v.loadUrl(BASE + "login.action");
                    return true;
                }
                return !allowed(r.getUrl(), r.isForMainFrame());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                if (allowed(r.getUrl(), r.isForMainFrame())) return null;
                return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageStarted(WebView v, String url, Bitmap icon) {
                navigation++;
                syncing = false;
                read.setEnabled(false);
                Uri uri = Uri.parse(url);
                if (!allowed(uri, true)) { v.stopLoading(); finish(); return; }
                address.setText(uri.getHost());
            }
            @Override public void onPageFinished(WebView v, String url) {
                if (isDestroyed() || isFinishing() || !url.equals(v.getUrl()) || syncing) return;
                read.setEnabled(academicPage());
                if (automatic && SchoolService.verifiedPage(url)) readTable();
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) hint.setText("学校页面未加载完成，请检查校园网络。原来的课表和考表已保留。");
            }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                finish();
                return true;
            }
        });
        // The application profile and the school profile never share a cookie store.
        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptThirdPartyCookies(web, false);
        SharedPreferences prefs = getSharedPreferences("school-view", MODE_PRIVATE);
        if (account.equals(prefs.getString("account", null))) web.loadUrl(BASE + "login.action");
        else {
            web.clearCache(true);
            WebStorage.getInstance().deleteAllData();
            cookies.removeAllCookies(ignored -> {
                if (isDestroyed() || isFinishing()) return;
                prefs.edit().putString("account", account).apply();
                web.loadUrl(BASE + "login.action");
            });
        }
    }

    private void readTable() {
        if (!academicPage()) return;
        int page = navigation;
        read.setEnabled(false);
        if (automatic) {
            if (!SchoolService.verifiedPage(web.getUrl())) {
                web.loadUrl(BASE + "home.action");
                return;
            }
            syncing = true;
            hint.setText("正在同步本学期课表、期末、期中、补考和缓考安排…");
            SchoolService.read(web, getIntent().getStringExtra("term"), result -> {
                if (isFinishing() || isDestroyed() || navigation != page) return;
                if ("verify".equals(result)) {
                    hint.setText("请在学校网页完成验证。若没有自动继续，请点右上角「继续同步」。");
                    read.setEnabled(true);
                    return;
                }
                setResult(RESULT_OK, new Intent().putExtra("table", result));
                finish();
            });
            return;
        }
        web.evaluateJavascript(script, raw -> {
            if (isFinishing() || isDestroyed() || navigation != page || !academicPage()) return;
            read.setEnabled(true);
            try {
                Object value = new JSONTokener(raw).nextValue();
                if (value instanceof String && !((String)value).isEmpty() && ((String)value).length() <= 120000) {
                    setResult(RESULT_OK, new Intent().putExtra("table", (String)value));
                    finish();
                    return;
                }
            } catch (Exception ignored) { /* An incomplete page must never replace the cache. */ }
            hint.setText("未识别到完整表格。" + guide);
        });
    }

    @Override public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else finish();
    }

    @Override protected void onDestroy() {
        if (web != null) {
            ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();
        }
        super.onDestroy();
    }
}
