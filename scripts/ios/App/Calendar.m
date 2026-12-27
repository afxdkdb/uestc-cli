#import "Campus.h"
#import <EventKit/EventKit.h>

static BOOL reconcile(EKEventStore *store, NSDictionary *data) {
    NSString *account = data[@"account"];
    NSArray *rows = data[@"events"];
    BOOL clear = [data[@"op"] isEqual:@"clear"];
    if (!campusMatches(account, @"[a-f0-9]{32}") || ![rows isKindOfClass:NSArray.class] ||
        rows.count > 250 || clear != (rows.count == 0) || ![data[@"start"] isKindOfClass:NSNumber.class] ||
        ![data[@"end"] isKindOfClass:NSNumber.class]) return NO;
    NSTimeInterval start = [data[@"start"] doubleValue] / 1000, end = [data[@"end"] doubleValue] / 1000;
    if (fabs(start - NSDate.date.timeIntervalSince1970) > 2 * 86400 || end != start + 30 * 86400) return NO;
    NSUserDefaults *prefs = NSUserDefaults.standardUserDefaults;
    NSString *calendarID = [prefs stringForKey:@"campus.calendar.id"];
    EKCalendar *calendar = calendarID ? [store calendarWithIdentifier:calendarID] : nil;
    if (!calendar) {
        if (clear) return YES;
        EKSource *source = nil;
        for (EKSource *item in store.sources) if (item.sourceType == EKSourceTypeLocal) { source = item; break; }
        if (!source) source = store.defaultCalendarForNewEvents.source;
        if (!source) return NO;
        calendar = [EKCalendar calendarForEntityType:EKEntityTypeEvent eventStore:store];
        calendar.title = @"成电校园";
        calendar.source = source;
        if (![store saveCalendar:calendar commit:YES error:nil]) return NO;
        [prefs setObject:calendar.calendarIdentifier forKey:@"campus.calendar.id"];
    }
    if (!calendar.allowsContentModifications) return NO;
    NSPredicate *query = [store predicateForEventsWithStartDate:[NSDate dateWithTimeIntervalSince1970:start]
        endDate:[NSDate dateWithTimeIntervalSince1970:end] calendars:@[calendar]];
    NSString *prefix = [NSString stringWithFormat:@"成电校园/%@/", account];
    NSMutableDictionary<NSString *, EKEvent *> *existing = [NSMutableDictionary dictionary];
    NSMutableArray<EKEvent *> *stale = [NSMutableArray array];
    for (EKEvent *event in [store eventsMatchingPredicate:query]) {
        NSString *marker = event.notes;
        if (!event.hasRecurrenceRules && event.startDate.timeIntervalSince1970 >= start &&
            event.startDate.timeIntervalSince1970 < end && [marker hasPrefix:prefix] &&
            campusMatches([marker substringFromIndex:prefix.length], @"[a-f0-9]{32}")) {
            if (existing[marker]) [stale addObject:existing[marker]];
            existing[marker] = event;
        }
    }
    NSMutableSet *seen = [NSMutableSet set];
    for (NSDictionary *row in rows) {
        if (![row isKindOfClass:NSDictionary.class] || !campusMatches(row[@"key"], @"[a-f0-9]{32}") ||
            ![row[@"title"] isKindOfClass:NSString.class] || ![row[@"place"] isKindOfClass:NSString.class] ||
            [row[@"title"] length] > 160 || [row[@"place"] length] > 160 ||
            ![row[@"from"] isKindOfClass:NSNumber.class] || ![row[@"to"] isKindOfClass:NSNumber.class]) return NO;
        NSTimeInterval from = [row[@"from"] doubleValue]/1000, to = [row[@"to"] doubleValue]/1000;
        NSString *marker = [prefix stringByAppendingString:row[@"key"]];
        if (from < start || from >= end || to <= from || to > from + 86400 || [seen containsObject:marker]) return NO;
        [seen addObject:marker];
        EKEvent *event = existing[marker] ?: [EKEvent eventWithEventStore:store];
        [existing removeObjectForKey:marker];
        event.calendar = calendar;
        event.notes = marker;
        event.title = row[@"title"];
        event.location = row[@"place"];
        event.timeZone = [NSTimeZone timeZoneWithName:@"Asia/Shanghai"];
        event.startDate = [NSDate dateWithTimeIntervalSince1970:from];
        event.endDate = [NSDate dateWithTimeIntervalSince1970:to];
        if (![store saveEvent:event span:EKSpanThisEvent commit:NO error:nil]) return NO;
    }
    [stale addObjectsFromArray:existing.allValues];
    for (EKEvent *event in stale)
        if (![store removeEvent:event span:EKSpanThisEvent commit:NO error:nil]) return NO;
    return (!stale.count && !rows.count) || [store commit:nil];
}

void campusCalendar(NSDictionary *data, CampusReply reply) {
    static BOOL busy = NO;
    if (busy) { reply(@NO, nil); return; }
    busy = YES;
    EKEventStore *store = [EKEventStore new];
    [store requestFullAccessToEventsWithCompletion:^(BOOL granted, NSError *error) {
        BOOL ok = granted && !error && reconcile(store, data);
        dispatch_async(dispatch_get_main_queue(), ^{ busy = NO; reply(@(ok), nil); });
    }];
}
