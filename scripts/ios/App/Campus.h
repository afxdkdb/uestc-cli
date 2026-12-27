#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>

typedef void (^CampusReply)(id result, NSString *error);

@interface CampusDevice : NSObject
- (instancetype)initWithWindow:(UIWindow *)window;
- (void)activate;
- (void)inactive;
- (void)background;
- (void)handle:(NSString *)payload reply:(CampusReply)reply;
@end

void campusCalendar(NSDictionary *data, CampusReply reply);
void campusPrepareVault(void);
BOOL campusKeepQueue(NSArray *alarms);
void campusRegisterRefresh(void);
void campusReminders(NSString *payload, CampusReply reply);

@interface School : UIViewController <WKNavigationDelegate>
- (instancetype)initWithAction:(NSString *)action owner:(NSString *)owner
                         term:(NSString *)term completion:(void (^)(NSString *))completion;
+ (NSString *)syncScript:(NSString *)source;
- (void)cancel;
@end

static inline NSString *campusScript(NSString *name) {
    NSURL *url = [NSBundle.mainBundle URLForResource:name withExtension:@"js"];
    return url ? [NSString stringWithContentsOfURL:url encoding:NSUTF8StringEncoding error:nil] : nil;
}

static inline BOOL campusMatches(NSString *value, NSString *pattern) {
    return [value isKindOfClass:NSString.class] &&
        [[NSPredicate predicateWithFormat:@"SELF MATCHES %@", pattern] evaluateWithObject:value];
}

static inline void campusFill(UIView *view, UILayoutGuide *guide) {
    view.translatesAutoresizingMaskIntoConstraints = NO;
    [NSLayoutConstraint activateConstraints:@[
        [view.topAnchor constraintEqualToAnchor:guide.topAnchor],
        [view.bottomAnchor constraintEqualToAnchor:guide.bottomAnchor],
        [view.leadingAnchor constraintEqualToAnchor:guide.leadingAnchor],
        [view.trailingAnchor constraintEqualToAnchor:guide.trailingAnchor]
    ]];
}
