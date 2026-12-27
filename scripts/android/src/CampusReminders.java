package io.github.uestccli.campus;

import android.app.*;
import android.content.*;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Single account snapshot. Jobs carry no event details and always consult the latest plan. */
public final class CampusReminders extends BroadcastReceiver {
    private static final String CHANNEL = "campus-agenda";
    private static final String DATA = "widget-v1";
    private static final int LIMIT = 60;
    private static final long DAY = 86400000L;

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(DATA, Context.MODE_PRIVATE);
    }

    static JSONObject snapshot(Context c) {
        try { return new JSONObject(prefs(c).getString(DATA, "{}")); }
        catch (JSONException ignored) { return new JSONObject(); }
    }

    static boolean allowed(Context c) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        NotificationChannel channel = new NotificationChannel(CHANNEL, "课程、考试与日程", NotificationManager.IMPORTANCE_DEFAULT);
        manager.createNotificationChannel(channel);
        return manager.areNotificationsEnabled() && manager.getNotificationChannel(CHANNEL).getImportance() > 0;
    }

    private static void setAlarm(Context c, long at, boolean reminder) {
        AlarmManager manager = c.getSystemService(AlarmManager.class);
        Intent action = new Intent(c, CampusReminders.class).setAction(reminder ? "reminder" : "widget");
        PendingIntent pending = PendingIntent.getBroadcast(c, reminder ? 1 : 2, action, PendingIntent.FLAG_IMMUTABLE);
        if (at == Long.MAX_VALUE) manager.cancel(pending);
        else if (reminder) manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
        else manager.set(AlarmManager.RTC, at, pending);
    }

    private static String category(String kind) {
        return "class".equals(kind) ? "上课" : "exam".equals(kind) ? "考试" : "日程";
    }

    private static void remind(Context c, JSONObject event) {
        if (!allowed(c)) return;
        String title = category(event.optString("kind")) + "提醒";
        Notification note = new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_reminder)
                .setContentTitle("成电校园 · " + title)
                .setContentText("轻触查看即将开始的安排")
                .setContentIntent(CampusWidgets.open(c))
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setAutoCancel(true).build();
        c.getSystemService(NotificationManager.class).notify(70, note);
    }

    private static void refresh(Context c, JSONObject data, boolean fire) throws JSONException {
        long now = System.currentTimeMillis(), next = Long.MAX_VALUE;
        JSONArray alarms = data.optJSONArray("alarms"), future = new JSONArray();
        JSONObject latest = null;
        for (int i = 0; alarms != null && i < alarms.length(); i++) {
            JSONObject alarm = alarms.getJSONObject(i);
            long at = alarm.getLong("at");
            if (at > now && at <= now + DAY * 7) {
                future.put(alarm);
                next = Math.min(at, next);
            } else if (fire && at <= now && at > now - 30 * 60000 && alarm.getLong("start") > now) {
                latest = alarm;
            }
        }
        data.put("alarms", future);
        prefs(c).edit().putString(DATA, data.toString()).apply();
        setAlarm(c, next, true);
        if (latest != null) remind(c, latest);
        long repaint = Long.MAX_VALUE;
        if (data.optBoolean("widget")) {
            JSONArray events = data.getJSONArray("events");
            for (int i = 0; i < events.length(); i++) {
                long start = events.getJSONObject(i).getLong("start");
                if (start > now) repaint = Math.min(repaint, start);
            }
            if (events.length() > 0) repaint = Math.min(repaint, now + DAY - (now + 28800000L) % DAY);
        }
        setAlarm(c, repaint, false);
        CampusWidgets.refresh(c, data);
    }

    static boolean update(Context c, String payload) {
        if (payload == null || payload.length() > 65536) return false;
        try {
            JSONObject data = new JSONObject(payload);
            JSONArray alarms = data.getJSONArray("alarms"), events = data.getJSONArray("events");
            if (alarms.length() > LIMIT || events.length() > 102) return false;
            for (int i = 0; i < alarms.length(); i++) {
                JSONObject alarm = alarms.getJSONObject(i);
                if (alarm.getLong("at") >= alarm.getLong("start") ||
                        !alarm.getString("kind").matches("class|task|exam")) return false;
            }
            if (!data.getBoolean("widget")) data = new JSONObject().put("alarms", alarms);
            if (alarms.length() == 0) c.getSystemService(NotificationManager.class).cancel(70);
            refresh(c, data, false);
            return true;
        } catch (JSONException | RuntimeException error) { return false; }
    }

    @Override public void onReceive(Context c, Intent intent) {
        try { refresh(c, snapshot(c), true); }
        catch (JSONException | RuntimeException ignored) {
            prefs(c).edit().clear().apply();
            CampusWidgets.refresh(c, new JSONObject());
        }
    }
}
