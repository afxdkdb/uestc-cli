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

    static boolean test(Context c) {
        if (!allowed(c)) return false;
        Notification note = new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_reminder).setContentTitle("成电校园 · 提醒自检")
                .setContentText("这是测试通知，不影响课程提醒。").setAutoCancel(true)
                .setContentIntent(CampusWidgets.open(c)).setTimeoutAfter(60000).build();
        c.getSystemService(NotificationManager.class).notify(71, note);
        return true;
    }

    private static void remind(Context c, JSONObject event) {
        if (!allowed(c)) return;
        long start = event.optLong("start");
        long until = start - System.currentTimeMillis();
        if (until <= 0) return;
        String title = category(event.optString("kind")) + (event.optBoolean("depart") ? "出发提醒" : "提醒");
        boolean exams = "exam".equals(event.optString("kind"));
        boolean tasks = "task".equals(event.optString("kind"));
        android.graphics.drawable.Icon icon = android.graphics.drawable.Icon.createWithResource(c, R.drawable.ic_reminder);
        Notification.Builder note = new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_reminder)
                .setContentTitle("成电校园 · " + title)
                .setContentText(event.optBoolean("depart") ? "请预留路程时间，轻触查看安排" : "轻触查看即将开始的安排")
                .setContentIntent(CampusWidgets.open(c, tasks ? "todos" : exams ? "revision" : "plan"))
                .addAction(new Notification.Action.Builder(icon, tasks || exams ? "今日日程" : "课程知识库",
                        CampusWidgets.open(c, tasks || exams ? "plan" : "knowledge")).build())
                .addAction(new Notification.Action.Builder(icon, tasks ? "查看待办" : exams ? "复习计划" : "查自习室",
                        CampusWidgets.open(c, tasks ? "todos" : exams ? "revision" : "room")).build())
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setAutoCancel(true).setTimeoutAfter(until);
        if (!"task".equals(event.optString("kind")) && until <= 2 * 3600000L) {
            note.setWhen(start).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true);
        }
        c.getSystemService(NotificationManager.class).notify(70, note.build());
    }

    private static void refresh(Context c, JSONObject data, boolean fire) throws JSONException {
        long now = System.currentTimeMillis(), next = Long.MAX_VALUE;
        JSONArray alarms = data.optJSONArray("alarms"), future = new JSONArray();
        JSONArray reserve = data.optJSONArray("reserve"), remaining = new JSONArray();
        if (alarms == null) alarms = new JSONArray();
        if (reserve != null) for (int i = 0; i < reserve.length(); i++) alarms.put(reserve.getJSONObject(i));
        JSONObject latest = null;
        for (int i = 0; i < alarms.length(); i++) {
            JSONObject alarm = alarms.getJSONObject(i);
            long at = alarm.getLong("at");
            if (at > now && (at > now + DAY * 7 || future.length() >= LIMIT)) {
                remaining.put(alarm);
            } else if (at > now) {
                future.put(alarm);
                next = Math.min(at, next);
            } else if (fire && at <= now && at > now - 30 * 60000 && alarm.getLong("start") > now) {
                latest = alarm;
            }
        }
        data.put("alarms", future);
        if (remaining.length() > 0) data.put("reserve", remaining);
        else data.remove("reserve");
        prefs(c).edit().putString(DATA, data.toString()).apply();
        setAlarm(c, next, true);
        if (latest != null) remind(c, latest);
        long repaint = remaining.length() > 0 ? now + DAY - (now + 28800000L) % DAY : Long.MAX_VALUE;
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
            JSONArray reserve = data.optJSONArray("reserve");
            if (reserve == null) reserve = new JSONArray();
            if (reserve.length() + alarms.length() > 360) return false;
            long previous = 0, maximum = System.currentTimeMillis() + 30 * DAY;
            for (JSONArray batch : new JSONArray[]{alarms,reserve}) {
                for (int i = 0; i < batch.length(); i++) {
                    JSONObject alarm = batch.getJSONObject(i);
                    long at = alarm.getLong("at");
                    if (at <= previous || at > maximum || at >= alarm.getLong("start") ||
                            !alarm.getString("kind").matches("class|task|exam")) return false;
                    previous = at;
                    JSONObject entry = new JSONObject().put("at",at).put("start",alarm.getLong("start"))
                            .put("kind",alarm.getString("kind"));
                    if (alarm.optBoolean("depart") && !"task".equals(alarm.getString("kind"))) entry.put("depart",true);
                    batch.put(i, entry);
                }
            }
            if (!data.getBoolean("widget")) data = new JSONObject().put("alarms", alarms).put("reserve",reserve);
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
