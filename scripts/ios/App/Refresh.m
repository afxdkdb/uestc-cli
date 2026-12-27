#import "Campus.h"
#import <BackgroundTasks/BackgroundTasks.h>

// The queue is local, never includes event text and never logs into campus.
// A background launch consumes the same small time-only payload as the app.
static NSString *identifier(void) {
    return [NSBundle.mainBundle.bundleIdentifier stringByAppendingString:@".agenda"];
}

static NSURL *queueFile(void) {
    NSURL *root = [NSFileManager.defaultManager URLForDirectory:NSApplicationSupportDirectory
        inDomain:NSUserDomainMask appropriateForURL:nil create:NO error:nil];
    return [root URLByAppendingPathComponent:@"Campus/notification-plan.json"];
}

BOOL campusKeepQueue(NSArray *alarms) {
    BGTaskScheduler *scheduler = BGTaskScheduler.sharedScheduler;
    [scheduler cancelTaskRequestWithIdentifier:identifier()];
    NSURL *url = queueFile();
    if (!url) return alarms.count == 0;
    if (!alarms.count) {
        return ![NSFileManager.defaultManager fileExistsAtPath:url.path] ||
            [NSFileManager.defaultManager removeItemAtURL:url error:nil];
    }
    NSData *data = [NSJSONSerialization dataWithJSONObject:@{@"alarms":@[],@"reserve":alarms} options:0 error:nil];
    if (![data writeToURL:url options:NSDataWritingAtomic | NSDataWritingFileProtectionCompleteUntilFirstUserAuthentication
            error:nil]) return NO;
    BGAppRefreshTaskRequest *request = [[BGAppRefreshTaskRequest alloc] initWithIdentifier:identifier()];
    request.earliestBeginDate = [NSDate dateWithTimeIntervalSinceNow:6*3600];
    // Background refresh may be disabled. The ordinary seven-day queue still works.
    [scheduler submitTaskRequest:request error:nil];
    return YES;
}

void campusRegisterRefresh(void) {
    [BGTaskScheduler.sharedScheduler registerForTaskWithIdentifier:identifier() usingQueue:dispatch_get_main_queue()
        launchHandler:^(BGTask *task) {
            __block BOOL ended = NO;
            task.expirationHandler = ^{
                dispatch_async(dispatch_get_main_queue(), ^{
                    if (!ended) { ended = YES; [task setTaskCompletedWithSuccess:NO]; }
                });
            };
            NSString *payload = [NSString stringWithContentsOfURL:queueFile() encoding:NSUTF8StringEncoding error:nil];
            if (!payload.length) { ended = YES; [task setTaskCompletedWithSuccess:YES]; return; }
            campusReminders(payload, ^(id result, NSString *error) {
                if (ended) return;
                ended = YES;
                [task setTaskCompletedWithSuccess:[result isEqual:@YES] && !error];
            });
        }];
}
