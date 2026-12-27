package io.github.uestccli.campus;

import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.provider.CalendarContract;
import android.provider.CalendarContract.Calendars;
import android.provider.CalendarContract.Events;
import java.util.*;
import org.json.*;

/** One local calendar, only events written by this installation for the active account. */
final class CampusCalendar {
    private static final String NAME = "成电校园";
    private static final String ACCOUNT = "io.github.uestccli.campus";
    private static final long DAY = 86400000L;

    private static long calendar(ContentResolver db, boolean create) throws Exception {
        try (Cursor cursor = db.query(Calendars.CONTENT_URI, new String[]{Calendars._ID},
                Calendars.ACCOUNT_TYPE + "=? AND " + Calendars.ACCOUNT_NAME + "=? AND " + Calendars.NAME + "=?",
                new String[]{CalendarContract.ACCOUNT_TYPE_LOCAL, ACCOUNT, NAME}, null)) {
            if (cursor == null) throw new IllegalStateException();
            if (cursor.moveToFirst()) return cursor.getLong(0);
        }
        if (!create) return -1;
        ContentValues values = new ContentValues();
        values.put(Calendars.ACCOUNT_NAME, ACCOUNT);
        values.put(Calendars.ACCOUNT_TYPE, CalendarContract.ACCOUNT_TYPE_LOCAL);
        values.put(Calendars.OWNER_ACCOUNT, ACCOUNT);
        values.put(Calendars.NAME, NAME);
        values.put(Calendars.CALENDAR_DISPLAY_NAME, NAME);
        values.put(Calendars.CALENDAR_COLOR, 0xff6458df);
        values.put(Calendars.CALENDAR_ACCESS_LEVEL, Calendars.CAL_ACCESS_OWNER);
        values.put(Calendars.CALENDAR_TIME_ZONE, "Asia/Shanghai");
        values.put(Calendars.VISIBLE, 1);
        values.put(Calendars.SYNC_EVENTS, 1);
        Uri target = Calendars.CONTENT_URI.buildUpon()
                .appendQueryParameter(CalendarContract.CALLER_IS_SYNCADAPTER, "true")
                .appendQueryParameter(Calendars.ACCOUNT_NAME, ACCOUNT)
                .appendQueryParameter(Calendars.ACCOUNT_TYPE, CalendarContract.ACCOUNT_TYPE_LOCAL).build();
        return ContentUris.parseId(db.insert(target, values));
    }

    static synchronized boolean reconcile(Context context, JSONObject data) {
        try {
            ContentResolver db = context.getContentResolver();
            String account = data.getString("account");
            boolean clear = "clear".equals(data.getString("op"));
            JSONArray rows = data.getJSONArray("events");
            long start = data.getLong("start"), end = data.getLong("end");
            if (!account.matches("[a-f0-9]{32}") || rows.length() > 250 || clear != (rows.length() == 0) ||
                    Math.abs(start - System.currentTimeMillis()) > 2 * DAY || end != start + 30 * DAY) return false;
            long id = calendar(db, !clear);
            if (id < 0) return clear;
            String prefix = "成电校园/" + account + "/";
            Map<String,Long> existing = new HashMap<>();
            ArrayList<ContentProviderOperation> changes = new ArrayList<>();
            try (Cursor cursor = db.query(Events.CONTENT_URI, new String[]{Events._ID, Events.DESCRIPTION},
                    Events.CALENDAR_ID+"=? AND "+Events.DTSTART+">=? AND "+Events.DTSTART+"<? AND "+
                    Events.DELETED+"=0 AND "+Events.CUSTOM_APP_PACKAGE+"=?",
                    new String[]{""+id, ""+start, ""+end, context.getPackageName()}, null)) {
                if (cursor == null) return false;
                while (cursor.moveToNext()) {
                    String marker = cursor.getString(1);
                    if (marker == null || !marker.startsWith(prefix) || !marker.substring(prefix.length()).matches("[a-f0-9]{32}")) continue;
                    Long duplicate = existing.put(marker, cursor.getLong(0));
                    if (duplicate != null) changes.add(remove(duplicate));
                }
            }
            Set<String> seen = new HashSet<>();
            for (int i = 0; i < rows.length(); i++) {
                JSONObject row = rows.getJSONObject(i);
                long from = row.getLong("from"), to = row.getLong("to");
                String key = row.getString("key"), title = row.getString("title"), place = row.getString("place");
                if (!key.matches("[a-f0-9]{32}") || !seen.add(key) || title.length() > 160 || place.length() > 160 ||
                        from < start || from >= end || to <= from || to > from + DAY) return false;
                ContentValues v = new ContentValues();
                v.put(Events.TITLE, title);
                v.put(Events.EVENT_LOCATION, place);
                v.put(Events.DTSTART, from);
                v.put(Events.DTEND, to);
                v.put(Events.EVENT_TIMEZONE, "Asia/Shanghai");
                v.put(Events.CUSTOM_APP_PACKAGE, context.getPackageName());
                v.put(Events.DESCRIPTION, prefix + key);
                Long old = existing.remove(prefix + key);
                if (old == null) v.put(Events.CALENDAR_ID, id);
                changes.add((old == null ? ContentProviderOperation.newInsert(Events.CONTENT_URI) :
                        ContentProviderOperation.newUpdate(ContentUris.withAppendedId(Events.CONTENT_URI, old)))
                        .withValues(v).build());
            }
            for (Long old : existing.values()) changes.add(remove(old));
            if (!changes.isEmpty()) db.applyBatch(CalendarContract.AUTHORITY, changes);
            return true;
        } catch (Exception error) { return false; }
    }

    private static ContentProviderOperation remove(long id) {
        return ContentProviderOperation.newDelete(ContentUris.withAppendedId(Events.CONTENT_URI, id)).build();
    }
}
