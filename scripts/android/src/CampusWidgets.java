package io.github.uestccli.campus;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Offline views only. The launcher never starts a WebView or a network sync. */
public class CampusWidgets extends AppWidgetProvider {
    public static final class Next extends CampusWidgets {}
    public static final class Today extends CampusWidgets {}
    public static final class Overview extends CampusWidgets {}

    static PendingIntent open(Context c) {
        return PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_IMMUTABLE);
    }

    private static String stamp(long time, String pattern) {
        if (time <= 0) return "未同步";
        return DateTimeFormatter.ofPattern(pattern, Locale.CHINA)
                .withZone(ZoneOffset.ofHours(8)).format(Instant.ofEpochMilli(time));
    }

    private static String summary(JSONObject e, String day) {
        long ts = e.optLong("start");
        String pattern = day.equals(stamp(ts, "yyyyMMdd")) ? "HH:mm" : "MM-dd HH:mm";
        return stamp(ts, pattern) + " " + e.optString("name") + " " + e.optString("place");
    }

    private static RemoteViews render(Context c, Class<?> type, JSONObject snapshot) {
        RemoteViews views = new RemoteViews(c.getPackageName(), R.layout.campus_widget);
        views.setOnClickPendingIntent(R.id.widget_card, open(c));
        boolean small = type == Next.class, large = type == Overview.class;
        views.setTextViewText(R.id.widget_title, c.getString(small ? R.string.widget_next :
                large ? R.string.widget_overview : R.string.widget_today));
        // Launchers may reapply actions to the existing view, so reset optional
        // fields even when switching to a hidden or empty snapshot.
        views.setViewVisibility(R.id.widget_power, View.GONE);
        views.setTextViewText(R.id.widget_power, "");
        views.setViewVisibility(R.id.widget_clock, View.GONE);
        views.setChronometer(R.id.widget_clock, SystemClock.elapsedRealtime(), "%s", false);
        if (!snapshot.optBoolean("widget")) {
            views.setTextViewText(R.id.widget_head, "详情已隐藏");
            views.setTextViewText(R.id.widget_body, "轻触打开成电校园");
            views.setTextViewText(R.id.widget_stamp, "可在偏好中设置");
            return views;
        }
        long now = System.currentTimeMillis();
        String day = stamp(now, "yyyyMMdd");
        JSONArray events = snapshot.optJSONArray("events");
        JSONObject first = null, exam = null;
        StringBuilder classes = new StringBuilder();
        int tasks = 0, count = 0;
        for (int i = 0; events != null && i < events.length(); i++) {
            JSONObject e = events.optJSONObject(i);
            if (e == null) continue;
            long start = e.optLong("start");
            boolean today = day.equals(stamp(start, "yyyyMMdd"));
            switch (e.optString("kind")) {
                case "class":
                    if (first == null && start > now) first = e;
                    if (today) {
                        if (count < 7) classes.append("\n").append(summary(e, day));
                        count++;
                    }
                    break;
                case "exam":
                    if (exam == null && start > now) exam = e;
                    break;
                case "task":
                    if (today) tasks++;
                    break;
            }
        }
        String updated = "课表 " + stamp(snapshot.optLong("scheduleAt"), "MM-dd HH:mm");
        if (small) {
            views.setTextViewText(R.id.widget_head, first == null ? "暂无后续课次" : first.optString("name"));
            if (first == null) views.setTextViewText(R.id.widget_body, "轻触查看课表");
            else {
                long start = first.optLong("start");
                views.setTextViewText(R.id.widget_body, stamp(start, "MM-dd HH:mm") + "\n" + first.optString("place"));
                // A distant next class is better expressed as a date than a multi-day clock.
                if (start - now < 86400000) {
                    views.setViewVisibility(R.id.widget_clock, View.VISIBLE);
                    views.setChronometerCountDown(R.id.widget_clock, true);
                    views.setChronometer(R.id.widget_clock, SystemClock.elapsedRealtime() + start - now, "%s 后", true);
                }
            }
        } else {
            String today = snapshot.optLong("scheduleAt") > 0 || count > 0 ? "今日 " + count + " 节课" : "课表未同步";
            views.setTextViewText(R.id.widget_head, today + "  ·  " + tasks + " 项待办");
            String next = first == null ? "暂无后续课次" : "下节  " + summary(first, day);
            String test = exam == null ? "暂无后续考试记录" : "考试  " + summary(exam, day);
            views.setTextViewText(R.id.widget_body, next + "\n" + test + (large && count > 0 ?
                    "\n\n今日课表" + classes + (count > 7 ? "\n轻触查看其余课程" : "") : ""));
            updated += "  ·  考表 " + stamp(snapshot.optLong("examsAt"), "MM-dd HH:mm");
            if (large) {
                String power = snapshot.optString("power"), card = snapshot.optString("balance");
                views.setViewVisibility(R.id.widget_power, View.VISIBLE);
                views.setTextViewText(R.id.widget_power, "余电 " + (power.isEmpty() ? "—" : power + " 度")
                        + "   ·   校园卡 " + (card.isEmpty() ? "—" : "¥ " + card));
            }
        }
        views.setTextViewText(R.id.widget_stamp, updated);
        return views;
    }

    static void refresh(Context c, JSONObject snapshot) {
        AppWidgetManager manager = AppWidgetManager.getInstance(c);
        if (manager == null) return;
        for (Class<?> type : new Class<?>[]{Next.class, Today.class, Overview.class}) {
            int[] ids = manager.getAppWidgetIds(new ComponentName(c, type));
            if (ids.length > 0) manager.updateAppWidget(ids, render(c, type, snapshot));
        }
    }

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        refresh(context, CampusReminders.snapshot(context));
    }
}
