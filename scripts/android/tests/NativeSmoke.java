package io.github.uestccli.campus;
import android.app.*;
import android.content.*;
import android.database.Cursor;
import android.os.*;
import android.webkit.*;
import android.view.WindowManager;
import android.provider.CalendarContract.Events;
import android.system.Os;
import android.util.Log;
import org.json.*;

/** Test-only activity. Excluded from the release source list. Use an empty emulator. */
public final class NativeSmoke extends Activity {
    private DeviceControls controls;
    private WebView view;
    private void deviceCheck() {
        controls = new DeviceControls(this);
        view = new WebView(this);
        WebMessagePort[] pair = view.createWebMessageChannel();
        pair[1].setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort port, WebMessage message) {
                try {
                    String result = message.getData();
                    switch (result) {
                        case "device:1:true":
                            check((getWindow().getAttributes().flags & WindowManager.LayoutParams.FLAG_SECURE)!=0,"screen-protection");
                            controls.handle(pair[0],"{\"op\":\"status\",\"id\":2}");
                            break;
                        case "device:2:01/1/0":
                            check(true, "device-status");
                            controls.handle(pair[0],"{\"op\":\"capture\",\"enabled\":false,\"id\":3}");
                            break;
                        case "device:3:true":
                            check((getWindow().getAttributes().flags & WindowManager.LayoutParams.FLAG_SECURE)==0,"screen-reset");
                            Log.i("CampusNativeSmoke","SUCCESS");
                            finish();
                            break;
                        default: throw new IllegalStateException("bad response");
                    }
                } catch (RuntimeException ex) { Log.i("CampusNativeSmoke","FAILED device-check"); finish(); }
            }
        });
        controls.handle(pair[0],"{\"op\":\"capture\",\"enabled\":true,\"id\":1}");
    }
    String account = "11111111111111111111111111111111";
    void check(boolean result, String name) {
        if (!result) throw new IllegalStateException(name);
        Log.i("CampusNativeSmoke", "PASS " + name);
    }
    int count(String suffix) {
        try(Cursor c = getContentResolver().query(Events.CONTENT_URI,new String[]{Events._ID},
            Events.DESCRIPTION+" LIKE ? AND "+Events.DELETED+"=0 AND "+Events.TITLE+"=?",
            new String[]{"成电校园/" + account + "/%",suffix},null)) {
            return c.getCount();
        }
    }
    void widgetCheck(long now) throws Exception {
        org.json.JSONObject event = new JSONObject().put("kind","exam").put("start",now+3600000)
                .put("name","Test subject").put("place","Room B");
        JSONObject snapshot = new JSONObject().put("widget",true).put("events",new JSONArray().put(event));
        android.widget.FrameLayout host = new android.widget.FrameLayout(this);
        android.view.View lock = CampusWidgets.render(this, CampusWidgets.Upcoming.class, snapshot).apply(this,host);
        android.widget.TextView clock = lock.findViewById(R.id.widget_clock);
        android.widget.TextView title = lock.findViewById(R.id.widget_title);
        check(title.getText().toString().startsWith("考试") && !title.getText().toString().contains("Test") &&
                lock.findViewById(R.id.widget_body)==null && clock.getVisibility()==android.view.View.VISIBLE,"widget-time-only");
        android.view.View exam = CampusWidgets.render(this, CampusWidgets.Exam.class, snapshot).apply(this,host);
        android.widget.TextView heading = exam.findViewById(R.id.widget_head);
        check(heading.getText().toString().equals("Test subject"),"widget-exam");
        android.view.View overview = CampusWidgets.render(this, CampusWidgets.Overview.class,snapshot).apply(this,host);
        for (int target : new int[]{R.id.widget_knowledge,R.id.widget_degree,R.id.widget_todos}) {
            check(overview.findViewById(target).hasOnClickListeners(),"widget-launch-target");
        }
        CampusWidgets.render(this, CampusWidgets.Overview.class, snapshot, 160, 100).reapply(this, overview);
        check(overview.findViewById(R.id.widget_links).getVisibility()==android.view.View.GONE &&
                overview.findViewById(R.id.widget_stamp).getVisibility()==android.view.View.GONE,"widget-compact");
        CampusWidgets.render(this, CampusWidgets.Overview.class, snapshot, 340, 350).reapply(this, overview);
        check(overview.findViewById(R.id.widget_links).getVisibility()==android.view.View.VISIBLE &&
                overview.findViewById(R.id.widget_stamp).getVisibility()==android.view.View.VISIBLE,"widget-expanded");
        snapshot.put("widget",false);
        CampusWidgets.render(this, CampusWidgets.Exam.class,snapshot).reapply(this,exam);
        CampusWidgets.render(this, CampusWidgets.Upcoming.class,snapshot).reapply(this,lock);
        check(heading.getText().toString().equals("详情已隐藏") && title.getText().toString().equals("详情已隐藏")
                && clock.getVisibility()==android.view.View.GONE,"widget-opt-out");
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (!getPackageName().endsWith(".smoketest") ||
                !("ranchu".equals(Build.HARDWARE) || "goldfish".equals(Build.HARDWARE))) {
            finish();
            return;
        }
        try {
            DeviceVault.prepare(this);
            String first=Os.getenv("CAMPUS_VAULT_SECRET");
            check(first!=null && first.length()==44,"keystore-generated");
            DeviceVault.prepare(this);
            check(first.equals(Os.getenv("CAMPUS_VAULT_SECRET")),"keystore-roundtrip");
            Os.unsetenv("CAMPUS_VAULT_SECRET");
            check(CampusReminders.test(this),"notification");
            long now=System.currentTimeMillis(), day=86400000L;
            JSONObject e = new JSONObject().put("from",now+3600000).put("to",now+4000000).put("title","Course A").put("key","33333333333333333333333333333333").put("place","Room A");
            JSONObject event = new JSONObject().put("op","calendar").put("account",account).put("start",now).put("end",now+30*day).put("events",new JSONArray().put(e));
            check(CampusCalendar.reconcile(this,event) && count("Course A")==1,"calendar-create");
            check(CampusCalendar.reconcile(this,event) && count("Course A")==1,"calendar-dedup");
            e.put("title","Course B").put("from",now+3500000);
            check(CampusCalendar.reconcile(this,event) && count("Course A")==0 && count("Course B")==1,"calendar-update");
            event.put("op","clear").put("events",new JSONArray()).put("account","55555555555555555555555555555555");
            check(CampusCalendar.reconcile(this,event) && count("Course B")==1,"calendar-isolation");
            event.put("account",account);
            check(CampusCalendar.reconcile(this,event) && count("Course B")==0,"calendar-clear");
            check(getSystemService(android.content.pm.ShortcutManager.class).getManifestShortcuts().size()==4,"shortcuts");
            for (String target : new String[]{"plan","revision","room","knowledge","degree","todos"})
                check(target.equals(MainActivity.shortcutTarget("io.github.uestccli.campus." + target)), "app-route");
            for (String blocked : new String[]{"plan","io.github.uestccli.campus.todos/","io.github.uestccli.campus.other","io.github.uestccli.campus.knowledge?x=1"})
                check(MainActivity.shortcutTarget(blocked)==null, "invalid-app-route");
            widgetCheck(now);
            JSONObject alarm = new JSONObject().put("depart",true).put("at",now+day).put("start",now+day+900000).put("kind","exam").put("note","excluded");
            JSONObject snapshot = new JSONObject().put("alarms",new JSONArray()).put("reserve",new JSONArray().put(alarm))
                    .put("events",new JSONArray()).put("widget",false);
            check(CampusReminders.update(this,snapshot.toString()),"reminder-queue");
            JSONObject saved = CampusReminders.snapshot(this);
            check(saved.getJSONArray("alarms").length()==1 && !saved.toString().contains("excluded"),"reminder-rollover");
            check(saved.getJSONArray("alarms").getJSONObject(0).optBoolean("depart"),"departure-kept");
            alarm.put("at",now+day*11).put("start",now+day*11+900000);
            check(CampusReminders.update(this,snapshot.toString()) && CampusReminders.snapshot(this).getJSONArray("reserve").length()==1,"reminder-reserve");
            snapshot.remove("reserve");
            check(CampusReminders.update(this,snapshot.toString()) && !CampusReminders.snapshot(this).has("reserve"),"reminder-clear");
            deviceCheck();
            return;
        } catch(Exception error) {
            Log.i("CampusNativeSmoke","FAILED "+error.getClass().getSimpleName());
        }
        finish();
    }
}
