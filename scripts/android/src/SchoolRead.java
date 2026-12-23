package io.github.uestccli.campus;

import android.os.Handler;
import android.os.Looper;
import android.webkit.WebView;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.function.IntConsumer;
import org.json.JSONTokener;
import org.json.JSONObject;

/** Read one verified page. A school page can consume window message events, so
 * query the result of this operation directly, without exposing a native JS API. */
final class SchoolRead {
    private final WebView web;
    private final IntConsumer progress;
    private final Consumer<String> complete;
    private final Handler timer = new Handler(Looper.getMainLooper());
    private final String key = JSONObject.quote("campus-" + UUID.randomUUID());
    private final String origin = "location.origin==='https://" + SchoolActivity.EAMS + "'";
    private final Runnable timeout = () -> finish("network");
    private final Runnable stalled = () -> finish("network");
    private boolean done;
    private int stage;

    SchoolRead(WebView web, IntConsumer progress, Consumer<String> complete) {
        this.web = web;
        this.progress = progress;
        this.complete = complete;
    }

    void start(String term) {
        if (term == null || !term.matches("20[0-9]{2}-20[0-9]{2}-[12]") || !valid()) {
            finish("verify");
            return;
        }
        StringBuilder source = new StringBuilder();
        try (BufferedReader in = new BufferedReader(new InputStreamReader(
                web.getContext().getAssets().open("sync-school.js"), StandardCharsets.UTF_8))) {
            for (String s; (s = in.readLine()) != null;) source.append(s).append('\n');
        } catch (IOException e) { finish("format"); return; }

        // The transient getter is scoped to this document and a unique read.
        // Its only outputs are a stage number, a fixed error code, or the reduced tables.
        String setup = "(()=>{if(!(" + origin + "))return false;" +
            "const key=" + key + ",ctl=new AbortController();let state=0,step=0;" +
            "Object.defineProperty(window,key,{configurable:true,value:stop=>{" +
            "if(stop){delete window[key];ctl.abort();return}return state}});" +
            "(" + source + ")(" + JSONObject.quote(term) + ",n=>state=step=n,ctl.signal)" +
            ".then(data=>{const s=JSON.stringify(data);state=s.length<=160000?s:'format'})" +
            ".catch(e=>{state=step+':'+(['identity','denied','verify','incomplete','term','format','entryMissing','entryEmpty','entryScripts','entryConflict','entryInvalid','entryMixed','entryBranches'].includes(e.message)?e.message:'network')});" +
            "return true})()";
        timer.postDelayed(timeout, 48000);
        timer.postDelayed(stalled, 15000);
        web.evaluateJavascript(setup, ok -> {
            if (done) return;
            if (!"true".equals(ok)) finish("unavailable");
            else poll();
        });
    }

    private boolean valid() { return SchoolService.verifiedPage(web.getUrl()); }

    private void poll() {
        if (done) return;
        if (!valid()) { finish("verify"); return; }
        web.evaluateJavascript(origin + " && window[" + key + "] && window[" + key + "]()", raw -> {
            if (done) return;
            if (!valid()) { finish("verify"); return; }
            Object value;
            try { value = new JSONTokener(raw).nextValue(); }
            catch (Exception e) { finish("unavailable"); return; }
            if (value instanceof String) {
                String result = (String)value;
                // Even a response faster than one poll must identify the failed step.
                if (result.matches("[0-9]:(identity|denied|verify|incomplete|term|format|network|entryMissing|entryEmpty|entryScripts|entryConflict|entryInvalid|entryMixed|entryBranches)")) {
                    progress.accept(result.charAt(0) - '0');
                    result = result.substring(2);
                }
                finish(result.length() <= 160000 ? result : "format");
            } else if (value instanceof Integer && (int)value >= stage && (int)value <= 9) {
                if (stage != (int)value) {
                    stage = (int)value;
                    progress.accept(stage);
                    timer.removeCallbacks(stalled);
                    timer.postDelayed(stalled, 15000);
                }
                timer.postDelayed(this::poll, 300);
            } else finish("unavailable");
        });
    }

    void cancel() { finish(null); }

    private void finish(String result) {
        if (done) return;
        done = true;
        timer.removeCallbacksAndMessages(null);
        if (valid()) web.evaluateJavascript(origin + " && window[" + key + "] && window[" + key + "](true)", null);
        if (result != null) complete.accept(result);
    }
}
