package io.github.uestccli.campus;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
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
    public static final class Upcoming extends CampusWidgets {}
    public static final class Exam extends CampusWidgets {}
    public static final class Today extends CampusWidgets {}
    public static final class Overview extends CampusWidgets {}

    static PendingIntent open(Context c) {
        return open(c,false);
    }

    static PendingIntent open(Context c, boolean exams) {
        return open(c,exams ? "revision" : "plan");
    }

    static PendingIntent open(Context c, String target) {
        return PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class)
                .setAction("io.github.uestccli.campus." + target)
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

    // The optional lock-screen strip never binds a title, seat, classroom or balance.
    private static RemoteViews timeOnly(Context c, JSONObject snapshot) {
        RemoteViews views = new RemoteViews(c.getPackageName(), R.layout.widget_time);
        long now = System.currentTimeMillis();
        long start = Long.MAX_VALUE;
        boolean exams = false;
        boolean enabled = snapshot.optBoolean("widget");
        JSONArray events = enabled ? snapshot.optJSONArray("events") : null;
        for (int i = 0; events != null && i < events.length(); i++) {
            JSONObject e = events.optJSONObject(i);
            if (e == null) continue;
            String kind = e.optString("kind");
            long at = e.optLong("start");
            if (at <= now || at >= start || !("class".equals(kind) || "exam".equals(kind))) continue;
            start = at;
            exams = "exam".equals(kind);
        }
        views.setOnClickPendingIntent(R.id.widget_card, open(c, exams));
        boolean timed = start != Long.MAX_VALUE && start - now < 86400000L;
        String text = enabled ? "暂无近期安排" : "详情已隐藏";
        if (start != Long.MAX_VALUE) {
            text = (exams ? "考试  " : "上课  ") + stamp(start, "MM-dd HH:mm");
        }
        views.setTextViewText(R.id.widget_title, text);
        views.setViewVisibility(R.id.widget_clock, timed ? View.VISIBLE : View.GONE);
        views.setChronometerCountDown(R.id.widget_clock, true);
        views.setChronometer(R.id.widget_clock, SystemClock.elapsedRealtime() + (timed ? start - now : 0), "%s 后", timed);
        return views;
    }

    static RemoteViews render(Context c, Class<?> type, JSONObject snapshot) {
        return render(c, type, snapshot, 0, 0);
    }

    // Use the launcher's dp bounds per widget, including when reapplying the
    // same layout after a resize. A missing bound retains the default layout.
    static RemoteViews render(Context c, Class<?> type, JSONObject snapshot, int width, int height) {
        if (type == Upcoming.class) return timeOnly(c,snapshot);
        boolean narrow = width > 0 && width < 200;
        boolean shortCard = height > 0 && height < 144;
        boolean compact = narrow || shortCard;
        RemoteViews views = new RemoteViews(c.getPackageName(), R.layout.campus_widget);
        views.setOnClickPendingIntent(R.id.widget_card, open(c, type == Exam.class));
        boolean small = type == Next.class, large = type == Overview.class;
        int padding = Math.round((compact ? 7 : 12) * c.getResources().getDisplayMetrics().density);
        views.setViewPadding(R.id.widget_card, padding, padding, padding, padding);
        views.setTextViewTextSize(R.id.widget_head, android.util.TypedValue.COMPLEX_UNIT_SP, narrow ? 14 : 16);
        views.setViewVisibility(R.id.widget_stamp, shortCard ? View.GONE : View.VISIBLE);
        int rows = height <= 0 ? 7 : Math.max(0, Math.min(7, (height - 216) / 17));
        views.setTextViewText(R.id.widget_title, c.getString(type == Exam.class ? R.string.widget_exam : small ? R.string.widget_next :
                large ? R.string.widget_overview : R.string.widget_today));
        views.setViewVisibility(R.id.widget_links, large && !compact ? View.VISIBLE : View.GONE);
        if (large) {
            views.setOnClickPendingIntent(R.id.widget_knowledge, open(c,"knowledge"));
            views.setOnClickPendingIntent(R.id.widget_degree, open(c,"degree"));
            views.setOnClickPendingIntent(R.id.widget_todos, open(c,"todos"));
        }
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
                        if (count < rows) classes.append("\n").append(summary(e, day));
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
        if (small || type == Exam.class) {
            if (type == Exam.class) {
                first = exam;
                updated = "考表 " + stamp(snapshot.optLong("examsAt"), "MM-dd HH:mm");
            }
            views.setTextViewText(R.id.widget_head, first == null ? (small ? "暂无后续课次" : "暂无考试记录") : first.optString("name"));
            if (first == null) views.setTextViewText(R.id.widget_body, small ? "轻触查看课表" : "轻触查看考试");
            else {
                long start = first.optLong("start");
                views.setTextViewText(R.id.widget_body, stamp(start, shortCard && day.equals(stamp(start, "yyyyMMdd")) ? "HH:mm" : "MM-dd HH:mm") + (shortCard ? "  " : "\n") + first.optString("place"));
                // A distant next class is better expressed as a date than a multi-day clock.
                if (start - now < 86400000 && (!shortCard || height >= 106)) {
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
            views.setTextViewText(R.id.widget_body, next + "\n" + test + (large && count > 0 && rows > 0 ?
                    "\n\n今日课表" + classes + (count > rows ? "\n轻触查看其余课程" : "") : ""));
            updated += "  ·  考表 " + stamp(snapshot.optLong("examsAt"), "MM-dd HH:mm");
            if (large && !compact) {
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
        for (Class<?> type : new Class<?>[]{Next.class, Today.class, Overview.class, Upcoming.class, Exam.class}) {
            int[] ids = manager.getAppWidgetIds(new ComponentName(c, type));
            for (int id : ids)
                updateOne(c, manager, id, type, snapshot, manager.getAppWidgetOptions(id));
        }
    }

    private static void updateOne(Context c, AppWidgetManager manager, int id, Class<?> type,
                                  JSONObject snapshot, Bundle options) {
        boolean landscape = c.getResources().getConfiguration().orientation ==
                android.content.res.Configuration.ORIENTATION_LANDSCAPE;
        int w = options.getInt(landscape ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH :
                AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
        int h = options.getInt(landscape ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT :
                AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        manager.updateAppWidget(id, render(c, type, snapshot, w, h));
    }

    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager manager, int id, Bundle options) {
        updateOne(c, manager, id, getClass(), CampusReminders.snapshot(c), options);
    }

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        refresh(context, CampusReminders.snapshot(context));
    }
}
