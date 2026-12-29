#import "Campus.h"
#import <UserNotifications/UserNotifications.h>

// The WKWebView entry point has already checked the local origin and main frame.
// Only times and a fixed category cross this boundary. No calendar access needed.
void campusReminders(NSString *payload, CampusReply reply) {
    UNUserNotificationCenter *center = UNUserNotificationCenter.currentNotificationCenter;
    if ([payload isEqual:@"permission"]) {
        [center requestAuthorizationWithOptions:UNAuthorizationOptionAlert | UNAuthorizationOptionSound
                             completionHandler:^(BOOL granted, NSError *error) {
            dispatch_async(dispatch_get_main_queue(), ^{ reply(@(granted && !error), nil); });
        }];
        return;
    }
    if (payload.length > 65536) { reply(@NO, nil); return; }
    NSDictionary *data = [NSJSONSerialization JSONObjectWithData:[payload dataUsingEncoding:NSUTF8StringEncoding]
                                                        options:0 error:nil];
    NSArray *alarms = [data isKindOfClass:NSDictionary.class] ? data[@"alarms"] : nil;
    if (![alarms isKindOfClass:NSArray.class] || alarms.count > 60) { reply(@NO, nil); return; }
    NSArray *reserve = data[@"reserve"] ?: @[];
    if (![reserve isKindOfClass:NSArray.class] || alarms.count + reserve.count > 360) { reply(@NO,nil); return; }
    alarms = [alarms arrayByAddingObjectsFromArray:reserve];
    NSMutableArray *plan = [NSMutableArray array];
    NSMutableArray *identifiers = [NSMutableArray array];
    for (int i = 0; i < 60; i++) [identifiers addObject:[NSString stringWithFormat:@"campus-agenda-%d",i]];
    NSDictionary *types = @{@"exam":@"考试", @"class":@"上课", @"task":@"日程"};
    NSMutableArray *requests = [NSMutableArray array];
    NSTimeInterval now = NSDate.date.timeIntervalSince1970;
    NSTimeInterval previous = 0;
    for (NSDictionary *alarm in alarms) {
        if (![alarm isKindOfClass:NSDictionary.class] ||
            ![alarm[@"at"] isKindOfClass:NSNumber.class] || ![alarm[@"start"] isKindOfClass:NSNumber.class] ||
            ![alarm[@"kind"] isKindOfClass:NSString.class] || !types[alarm[@"kind"]]) {
            reply(@NO, nil); return;
        }
        NSTimeInterval delay = [alarm[@"at"] doubleValue] / 1000 - now;
        if (delay <= 0) continue;
        if (delay <= previous || delay > 30 * 86400 || [alarm[@"start"] doubleValue] <= [alarm[@"at"] doubleValue]) {
            reply(@NO, nil); return;
        }
        previous = delay;
        BOOL depart = [alarm[@"depart"] isEqual:@YES] && ![alarm[@"kind"] isEqual:@"task"];
        [plan addObject:@{@"at":alarm[@"at"], @"start":alarm[@"start"], @"kind":alarm[@"kind"], @"depart":@(depart)}];
        if (requests.count >= 60 || delay > 7 * 86400) continue;
        UNMutableNotificationContent *content = [UNMutableNotificationContent new];
        content.title = depart ? @"成电校园 · 出发提醒" : [NSString stringWithFormat:@"成电校园 · %@提醒", types[alarm[@"kind"]]];
        content.body = @"轻触查看即将开始的安排";
        content.sound = UNNotificationSound.defaultSound;
        UNTimeIntervalNotificationTrigger *trigger = [UNTimeIntervalNotificationTrigger
            triggerWithTimeInterval:MAX(1.0,delay) repeats:NO];
        [requests addObject:[UNNotificationRequest requestWithIdentifier:identifiers[requests.count]
                                                               content:content trigger:trigger]];
    }
    BOOL retained = campusKeepQueue(plan.count > requests.count ? plan : @[]);
    [center removePendingNotificationRequestsWithIdentifiers:identifiers];
    if (!requests.count) {
        [center removeDeliveredNotificationsWithIdentifiers:identifiers];
        reply(@(retained), nil);
        return;
    }
    dispatch_group_t pending = dispatch_group_create();
    __block BOOL ok = retained;
    for (UNNotificationRequest *request in requests) {
        dispatch_group_enter(pending);
        [center addNotificationRequest:request withCompletionHandler:^(NSError *error) {
            dispatch_async(dispatch_get_main_queue(), ^{
                if (error) ok = NO;
                dispatch_group_leave(pending);
            });
        }];
    }
    dispatch_group_notify(pending, dispatch_get_main_queue(), ^{ reply(@(ok), nil); });
}
