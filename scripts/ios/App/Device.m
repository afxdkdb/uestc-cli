#import "Campus.h"
#import <LocalAuthentication/LocalAuthentication.h>
#import <UserNotifications/UserNotifications.h>

// Owned by the only application scene. The cover is above any presented
// controller, including the separate school sign-in view.
@implementation CampusDevice {
    __weak UIWindow *_window;
    UIButton *_cover;
    BOOL _locked, _active, _checking;
    NSUserDefaults *_prefs;
}

- (instancetype)initWithWindow:(UIWindow *)window {
    self = [super init];
    if (self) {
        _window = window;
        _prefs = NSUserDefaults.standardUserDefaults;
        _locked = [_prefs boolForKey:@"campus.lock"];
        _cover = [UIButton buttonWithType:UIButtonTypeSystem];
        _cover.backgroundColor = UIColor.systemBackgroundColor;
        _cover.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
        [_cover addTarget:self action:@selector(unlock) forControlEvents:UIControlEventTouchUpInside];
        [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(recordingChanged:)
            name:UIScreenCapturedDidChangeNotification object:nil];
        [self updateCover];
    }
    return self;
}

- (BOOL)captured {
    return [_prefs boolForKey:@"campus.capture"] && _window.windowScene.screen.isCaptured;
}

- (void)recordingChanged:(NSNotification *)notification {
    [self updateCover];
}

- (void)updateCover {
    BOOL captured = self.captured;
    if (_active && !_locked && !captured) { [_cover removeFromSuperview]; return; }
    NSString *title = captured ? @"共享屏幕期间已隐藏成电校园" : _locked ? @"已锁定 · 轻触验证身份" : @"";
    [_cover setTitle:title forState:UIControlStateNormal];
    _cover.frame = _window.bounds;
    [_window addSubview:_cover];
}

- (void)activate {
    _active = YES;
    [self updateCover];
    [self unlock];
}

- (void)inactive {
    _active = NO;
    [self updateCover];
}

- (void)background {
    if ([_prefs boolForKey:@"campus.lock"]) _locked = YES;
    [self updateCover];
}

- (void)verify:(void (^)(BOOL))done {
    if (_checking || self.captured) { done(NO); return; }
    LAContext *context = [LAContext new];
    if (![context canEvaluatePolicy:LAPolicyDeviceOwnerAuthentication error:nil]) { done(NO); return; }
    _checking = YES;
    [context evaluatePolicy:LAPolicyDeviceOwnerAuthentication localizedReason:@"验证设备身份以访问成电校园"
        reply:^(BOOL success, NSError *error) {
            dispatch_async(dispatch_get_main_queue(), ^{
                self->_checking = NO;
                done(success && !error && self->_window.windowScene.activationState != UISceneActivationStateBackground);
            });
        }];
}

- (void)unlock {
    if (!_locked || !_active || _checking) return;
    [self verify:^(BOOL ok) {
        if (ok) self->_locked = NO;
        [self updateCover];
    }];
}

- (void)handle:(NSString *)payload reply:(CampusReply)reply {
    if (_locked || self.captured || payload.length > 160000) { reply(@NO,nil); return; }
    NSDictionary *data = [NSJSONSerialization JSONObjectWithData:[payload dataUsingEncoding:NSUTF8StringEncoding]
        options:0 error:nil];
    if (![data isKindOfClass:NSDictionary.class]) { reply(@NO,nil); return; }
    NSString *op = data[@"op"];
    if ([op isEqual:@"calendar"] || [op isEqual:@"clear"]) { campusCalendar(data, reply); return; }
    if ([op isEqual:@"lock"] || [op isEqual:@"capture"]) {
        if (![data[@"enabled"] isKindOfClass:NSNumber.class]) { reply(@NO,nil); return; }
        BOOL enabled = [data[@"enabled"] boolValue];
        if ([op isEqual:@"lock"]) {
            [self verify:^(BOOL ok) {
                if (ok) [self->_prefs setBool:enabled forKey:@"campus.lock"];
                reply(@(ok),nil);
            }];
        } else {
            [_prefs setBool:enabled forKey:@"campus.capture"];
            [self updateCover];
            reply(@YES,nil);
        }
        return;
    }
    UNUserNotificationCenter *center = UNUserNotificationCenter.currentNotificationCenter;
    if (![op isEqual:@"status"] && ![op isEqual:@"test"]) { reply(@NO,nil); return; }
    [center getNotificationSettingsWithCompletionHandler:^(UNNotificationSettings *settings) {
        BOOL allowed = settings.authorizationStatus == UNAuthorizationStatusAuthorized ||
            settings.authorizationStatus == UNAuthorizationStatusProvisional;
        if ([op isEqual:@"status"]) {
            [center getPendingNotificationRequestsWithCompletionHandler:^(NSArray<UNNotificationRequest *> *items) {
                int count = 0;
                for (UNNotificationRequest *item in items)
                    if ([item.identifier hasPrefix:@"campus-agenda-"]) count++;
                dispatch_async(dispatch_get_main_queue(), ^{
                    reply([NSString stringWithFormat:@"%d%d/%d/%d", [self->_prefs boolForKey:@"campus.lock"],
                        [self->_prefs boolForKey:@"campus.capture"],allowed,count],nil);
                });
            }];
        } else if (allowed) {
            UNMutableNotificationContent *content = [UNMutableNotificationContent new];
            content.title = @"成电校园 · 提醒自检";
            content.body = @"这是测试通知，不影响课程提醒。";
            UNNotificationRequest *test = [UNNotificationRequest requestWithIdentifier:@"campus-test" content:content trigger:nil];
            [center addNotificationRequest:test withCompletionHandler:^(NSError *error) {
                dispatch_async(dispatch_get_main_queue(), ^{ reply(@(!error),nil); });
            }];
        } else dispatch_async(dispatch_get_main_queue(), ^{ reply(@NO,nil); });
    }];
}
@end
