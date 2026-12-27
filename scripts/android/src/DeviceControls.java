package io.github.uestccli.campus;

import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.view.*;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.widget.Button;
import java.util.concurrent.CompletableFuture;
import org.json.*;

final class DeviceControls {
    static final int AUTH = 41, CALENDAR = 42;
    private static final String[] PERMISSIONS = {
        android.Manifest.permission.READ_CALENDAR, android.Manifest.permission.WRITE_CALENDAR
    };
    private final Activity host;
    private final SharedPreferences prefs;
    private Dialog shield;
    private CancellationSignal signal;
    private boolean challenging, locked;
    private Request pendingLock, pendingCalendar;

    DeviceControls(Activity host) {
        this.host = host;
        prefs = host.getSharedPreferences("device-controls", Context.MODE_PRIVATE);
        locked = prefs.getBoolean("lock", false);
        protect();
    }

    boolean protectedScreen() { return prefs.getBoolean("capture",false); }

    void protect() {
        if (protectedScreen()) host.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else host.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    void pause() {
        if (prefs.getBoolean("lock", false) && !challenging) locked = true;
    }

    void resume() {
        if (!locked || challenging || shield != null) return;
        shield = new Dialog(host, android.R.style.Theme_Material_Light_NoActionBar);
        Button retry = new Button(host);
        retry.setText("已锁定 · 轻触验证身份");
        retry.setOnClickListener(v -> authenticate());
        shield.setContentView(retry);
        shield.setCancelable(false);
        shield.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        shield.show();
        authenticate();
    }

    private void authenticate() {
        if (challenging) return;
        challenging = true;
        try {
            KeyguardManager manager = host.getSystemService(KeyguardManager.class);
            if (!manager.isDeviceSecure()) { result(false); return; }
            if (Build.VERSION.SDK_INT >= 29) {
                signal = new CancellationSignal();
                new BiometricPrompt.Builder(host).setTitle("解锁成电校园")
                        .setDeviceCredentialAllowed(true).build().authenticate(signal, host.getMainExecutor(),
                         new BiometricPrompt.AuthenticationCallback() {
                             @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult value) {
                                 result(true);
                             }
                             @Override public void onAuthenticationError(int code, CharSequence message) { result(false); }
                         });
            } else {
                Intent challenge = manager.createConfirmDeviceCredentialIntent("解锁成电校园", "请验证设备身份");
                if (challenge != null) host.startActivityForResult(challenge, AUTH);
                else result(false);
            }
        } catch (RuntimeException error) { result(false); }
    }

    void result(boolean ok) {
        if (!challenging || host.isDestroyed()) return;
        challenging = false;
        if (pendingLock != null) {
            if (ok) prefs.edit().putBoolean("lock", pendingLock.data.optBoolean("enabled")).apply();
            pendingLock.reply(ok);
            pendingLock = null;
        }
        if (ok) {
            locked = false;
            if (shield != null) shield.dismiss();
            shield = null;
        }
    }

    void destroy() {
        if (signal != null) signal.cancel();
        if (shield != null) shield.dismiss();
    }

    private static class Request {
        final WebMessagePort port;
        final JSONObject data;
        Request(WebMessagePort port, String payload) throws JSONException {
            this.port = port;
            data = new JSONObject(payload);
        }
        void reply(Object answer) {
            try { port.postMessage(new WebMessage("device:" + data.optInt("id") + ":" + answer)); }
            catch (RuntimeException ignored) { /* Dashboard closed. */ }
        }
    }

    void handle(WebMessagePort port, String payload) {
        if (payload.length() > 160000) return;
        Request req;
        try { req = new Request(port,payload); }
        catch (JSONException error) { return; }
        if (locked || challenging) { req.reply(false); return; }
        try {
            switch (req.data.optString("op")) {
                case "status":
                    JSONArray alarms = CampusReminders.snapshot(host).optJSONArray("alarms");
                    req.reply((prefs.getBoolean("lock",false) ? "1" : "0") +
                            (prefs.getBoolean("capture",false) ? "1" : "0") + "/" +
                            (CampusReminders.allowed(host) ? "1" : "0") + "/" + (alarms == null ? 0 : alarms.length()));
                    return;
                case "test":
                    req.reply(CampusReminders.test(host)); return;
                case "capture":
                    prefs.edit().putBoolean("capture",req.data.getBoolean("enabled")).apply();
                    protect();
                    req.reply(true); return;
                case "lock":
                    req.data.getBoolean("enabled");
                    pendingLock = req;
                    authenticate(); return;
                case "calendar": case "clear":
                    if (pendingCalendar != null) { req.reply(false); return; }
                    pendingCalendar = req;
                    if (calendarGranted()) calendarResult();
                    else host.requestPermissions(PERMISSIONS,CALENDAR);
                    return;
                default: req.reply(false);
            }
        } catch (RuntimeException | JSONException error) {
            if (pendingCalendar == req) pendingCalendar = null;
            req.reply(false);
        }
    }

    private boolean calendarGranted() {
        for (String permission : PERMISSIONS)
            if (host.checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) return false;
        return true;
    }

    void calendarResult() {
        Request req = pendingCalendar;
        pendingCalendar = null;
        if (req == null) return;
        if (!calendarGranted()) { req.reply(false); return; }
        CompletableFuture.supplyAsync(() -> CampusCalendar.reconcile(host.getApplicationContext(),req.data))
                .whenComplete((ok,error) -> host.runOnUiThread(() -> req.reply(error == null && ok)));
    }
}
