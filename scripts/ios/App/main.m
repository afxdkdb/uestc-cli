#import "Campus.h"
#import "Campus-Swift.h"
#import <UserNotifications/UserNotifications.h>
#import <NodeMobile/NodeMobile.h>
#include <stdlib.h>
#include <string.h>

// Node runs exactly once on a dedicated thread. node_start requires contiguous writable argv.
static void runNode(NSString *entry, NSString *root) {
    const char *script = entry.fileSystemRepresentation, *dir = root.fileSystemRepresentation;
    size_t a = strlen(script) + 1, b = strlen(dir) + 1;
    char *block = calloc(1, 5 + a + b);
    if (!block) return;
    char *args[] = { block, block + 5, block + 5 + a, NULL };
    memcpy(args[0], "node", 5);
    memcpy(args[1], script, a);
    memcpy(args[2], dir, b);
    campusPrepareVault();
    node_start(3, args);
    free(block);
}

static BOOL validExportName(NSString *name) {
    return name.length <= 128 && campusMatches(name, @"[\\p{L}0-9_-]+[.](ics|json|csv|png|xlsx|pdf|md|docx)");
}

@interface Campus : UIViewController <WKNavigationDelegate, WKUIDelegate,
    WKScriptMessageHandlerWithReply, UIDocumentPickerDelegate>
@property(nonatomic,strong) WKWebView *web;
@property(nonatomic,strong) CampusDevice *device;
@property(nonatomic,strong) School *school;
@property(nonatomic,strong) UILabel *status;
@property(nonatomic,strong) NSURL *root, *base, *exportDirectory;
@end

@implementation Campus
- (void)viewDidLoad {
    [super viewDidLoad];
    [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(launchShortcut:)
        name:@"CampusRoute" object:nil];
    self.view.backgroundColor = UIColor.systemBackgroundColor;
    UIImageView *crest = [[UIImageView alloc] initWithImage:[UIImage imageNamed:@"crest"]];
    crest.contentMode = UIViewContentModeScaleAspectFit;
    [crest.heightAnchor constraintEqualToConstant:84].active = YES;
    self.status = [UILabel new];
    self.status.numberOfLines = 0;
    self.status.textAlignment = NSTextAlignmentCenter;
    self.status.text = @"成电校园\n正在启动…";
    UIStackView *stack = [[UIStackView alloc] initWithArrangedSubviews:@[crest, self.status]];
    stack.axis = UILayoutConstraintAxisVertical;
    stack.spacing = 20;
    stack.translatesAutoresizingMaskIntoConstraints = NO;
    [self.view addSubview:stack];
    [NSLayoutConstraint activateConstraints:@[
        [stack.centerYAnchor constraintEqualToAnchor:self.view.centerYAnchor],
        [stack.leadingAnchor constraintEqualToAnchor:self.view.safeAreaLayoutGuide.leadingAnchor constant:22],
        [stack.trailingAnchor constraintEqualToAnchor:self.view.safeAreaLayoutGuide.trailingAnchor constant:-22]
    ]];
    NSFileManager *files = NSFileManager.defaultManager;
    NSURL *support = [files URLForDirectory:NSApplicationSupportDirectory inDomain:NSUserDomainMask
                          appropriateForURL:nil create:YES error:nil];
    self.root = [support URLByAppendingPathComponent:@"Campus" isDirectory:YES];
    NSString *entry = [NSBundle.mainBundle pathForResource:@"main" ofType:@"mjs" inDirectory:@"runtime"];
    if (!entry || !self.root || ![files createDirectoryAtURL:self.root withIntermediateDirectories:YES
            attributes:@{NSFileProtectionKey:NSFileProtectionCompleteUntilFirstUserAuthentication} error:nil]) {
        self.status.text = @"启动失败，请检查安装包和可用空间。";
        return;
    }
    [self.root setResourceValue:@YES forKey:NSURLIsExcludedFromBackupKey error:nil];
    NSURL *ready = [self.root URLByAppendingPathComponent:@"ready"];
    if ([files fileExistsAtPath:ready.path] && ![files removeItemAtURL:ready error:nil]) {
        self.status.text = @"无法初始化会话，请重新打开应用。";
        return;
    }
    self.exportDirectory = [NSURL fileURLWithPath:[NSTemporaryDirectory() stringByAppendingPathComponent:@"CampusExport"]];
    [self clearExport];
    NSString *path = self.root.path;
    static dispatch_once_t once;
    dispatch_once(&once, ^{
        NSThread *worker = [[NSThread alloc] initWithBlock:^{
            @autoreleasepool { runNode(entry, path); }
        }];
        worker.stackSize = 8 * 1024 * 1024;
        worker.name = @"CampusNode";
        [worker start];
    });
    [self waitForService:ready remaining:600];
}
- (void)waitForService:(NSURL *)ready remaining:(NSInteger)attempts {
    NSData *data = [NSData dataWithContentsOfURL:ready];
    if (!data && attempts > 0) {
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, NSEC_PER_SEC / 10), dispatch_get_main_queue(), ^{
            [self waitForService:ready remaining:attempts - 1];
        });
        return;
    }
    if (data) [NSFileManager.defaultManager removeItemAtURL:ready error:nil];
    NSDictionary *info = data ? [NSJSONSerialization JSONObjectWithData:data options:0 error:nil] : nil;
    self.status.text = @"本机服务启动未完成，请退出后重新打开应用。";
    if (![info isKindOfClass:NSDictionary.class] ||
        !campusMatches(info[@"base"], @"http://127[.]0[.]0[.]1:[0-9]{4,5}") ||
        ![info[@"cookie"] isKindOfClass:NSString.class]) return;
    self.base = [NSURL URLWithString:info[@"base"]];
    NSArray *cookies = [NSHTTPCookie cookiesWithResponseHeaderFields:@{@"Set-Cookie":info[@"cookie"]} forURL:self.base];
    NSHTTPCookie *cookie = cookies.firstObject;
    if (cookies.count != 1 || !cookie.isHTTPOnly || ![cookie.name isEqual:@"uestc_ui_token"]) return;
    [self openDashboard:cookie];
}
- (BOOL)local:(NSURL *)url {
    return [url.scheme isEqual:@"http"] && [url.host isEqual:@"127.0.0.1"] &&
        [url.port isEqual:self.base.port] && !url.user && !url.password;
}
- (void)openDashboard:(NSHTTPCookie *)cookie {
    WKWebViewConfiguration *config = [WKWebViewConfiguration new];
    config.websiteDataStore = WKWebsiteDataStore.defaultDataStore;
    [config.userContentController addScriptMessageHandlerWithReply:self
        contentWorld:WKContentWorld.pageWorld name:@"campus"];
    self.web = [[WKWebView alloc] initWithFrame:CGRectZero configuration:config];
    self.web.inspectable = NO;
    self.web.navigationDelegate = self;
    self.web.UIDelegate = self;
    self.web.hidden = YES;
    self.web.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
    [self.view addSubview:self.web];
    campusFill(self.web, self.view.safeAreaLayoutGuide);
    self.status.text = @"正在打开成电校园…";
    [config.websiteDataStore.httpCookieStore setCookie:cookie completionHandler:^{
        [self.web loadRequest:[NSURLRequest requestWithURL:self.base]];
    }];
}
- (void)webView:(WKWebView *)view decidePolicyForNavigationAction:(WKNavigationAction *)action
 decisionHandler:(void (^)(WKNavigationActionPolicy))decision {
    NSURL *url = action.request.URL;
    if (action.targetFrame.isMainFrame && [self local:url] && (!url.path.length || [url.path isEqual:@"/"])) {
        decision(WKNavigationActionPolicyAllow);
        return;
    }
    if ((!action.targetFrame || action.targetFrame.isMainFrame) && [url.scheme isEqual:@"https"] &&
        url.host.length && !url.user && !url.password && ![url.host isEqual:@"127.0.0.1"] &&
        ![url.host isEqual:@"localhost"] && ![url.host isEqual:@"::1"]) {
        [UIApplication.sharedApplication openURL:url options:@{} completionHandler:nil];
    }
    decision(WKNavigationActionPolicyCancel);
}
- (void)webView:(WKWebView *)view didFinishNavigation:(WKNavigation *)navigation {
    if (![self local:view.URL]) return;
    NSString *bridge = campusScript(@"Bridge");
    if (!bridge) return;
    [view evaluateJavaScript:bridge completionHandler:^(id value, NSError *error) {
        if (![value isEqual:@YES]) {
            self.status.text = @"页面初始化失败，请重新启动应用。";
            return;
        }
        self.status.superview.hidden = YES;
        view.hidden = NO;
        [self launchShortcut:nil];
#if TARGET_OS_SIMULATOR
        [self checkSimulator];
#endif
    }];
}
- (void)launchShortcut:(NSNotification *)notification {
    if (!self.web || self.web.hidden || ![self local:self.web.URL]) return;
    NSString *route = [NSUserDefaults.standardUserDefaults stringForKey:@"campus.route"];
    if (!campusMatches(route, @"plan|revision|room|knowledge|degree|todos")) return;
    [NSUserDefaults.standardUserDefaults removeObjectForKey:@"campus.route"];
    [self.web callAsyncJavaScript:@"document.dispatchEvent(new CustomEvent('campus-launch', {detail:route}));"
        arguments:@{@"route":route} inFrame:nil inContentWorld:WKContentWorld.pageWorld completionHandler:nil];
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)view {
    [self.school cancel];
    [view reload];
}
- (void)webView:(WKWebView *)view runJavaScriptConfirmPanelWithMessage:(NSString *)text
 initiatedByFrame:(WKFrameInfo *)frame completionHandler:(void (^)(BOOL))done {
    if (!frame.isMainFrame || ![self local:view.URL] || self.presentedViewController) { done(NO); return; }
    UIAlertController *prompt = [UIAlertController alertControllerWithTitle:@"成电校园"
        message:text preferredStyle:UIAlertControllerStyleAlert];
    [prompt addAction:[UIAlertAction actionWithTitle:@"取消" style:UIAlertActionStyleCancel handler:^(UIAlertAction *a){done(NO);}]];
    [prompt addAction:[UIAlertAction actionWithTitle:@"确定" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a){done(YES);}]];
    [self presentViewController:prompt animated:YES completion:nil];
}
- (void)clearExport {
    if (self.exportDirectory) [NSFileManager.defaultManager removeItemAtURL:self.exportDirectory error:nil];
}
- (void)documentPickerWasCancelled:(UIDocumentPickerViewController *)picker { [self clearExport]; }
- (void)documentPicker:(UIDocumentPickerViewController *)picker didPickDocumentsAtURLs:(NSArray<NSURL *> *)urls {
    [self clearExport];
}
- (BOOL)exportFile:(NSString *)payload {
    NSRange line = [payload rangeOfString:@"\n"];
    if (line.location == NSNotFound || line.location > 128 || payload.length > 12 * 1024 * 1024) return NO;
    NSString *name = [payload substringToIndex:line.location];
    if (!validExportName(name)) return NO;
    NSData *bytes = [[NSData alloc] initWithBase64EncodedString:[payload substringFromIndex:NSMaxRange(line)] options:0];
    if (!bytes.length || bytes.length > 8 * 1024 * 1024) return NO;
    [self clearExport];
    if (![NSFileManager.defaultManager createDirectoryAtURL:self.exportDirectory
            withIntermediateDirectories:YES attributes:nil error:nil]) return NO;
    NSURL *file = [self.exportDirectory URLByAppendingPathComponent:name];
    if (![bytes writeToURL:file options:NSDataWritingFileProtectionComplete | NSDataWritingAtomic error:nil]) return NO;
    UIDocumentPickerViewController *picker = [[UIDocumentPickerViewController alloc]
        initForExportingURLs:@[file] asCopy:YES];
    picker.delegate = self;
    [self presentViewController:picker animated:YES completion:nil];
    return YES;
}
- (void)userContentController:(WKUserContentController *)controller didReceiveScriptMessage:(WKScriptMessage *)message
 replyHandler:(CampusReply)reply {
    WKSecurityOrigin *origin = message.frameInfo.securityOrigin;
    if (message.webView != self.web || !message.frameInfo.isMainFrame || ![self local:self.web.URL] ||
        ![origin.protocol isEqual:@"http"] || ![origin.host isEqual:@"127.0.0.1"] ||
        origin.port != self.base.port.integerValue || ![message.body isKindOfClass:NSDictionary.class]) {
        reply(nil, @"访问受限"); return;
    }
    NSString *topic = message.body[@"topic"], *payload = message.body[@"payload"];
    if (![payload isKindOfClass:NSString.class] || ![topic isKindOfClass:NSString.class]) {
        reply(nil, @"操作不可用"); return;
    }
    if ([topic isEqual:@"campus-widget"]) {
        reply(@(payload.length <= 65536 && [CampusWidgetBridge applyPayload:payload]), nil);
        return;
    }
    BOOL reminders = [topic isEqual:@"campus-reminders"];
    if ((self.presentedViewController || self.school) && (!reminders || [payload isEqual:@"permission"])) {
        reply(nil, @"操作不可用"); return;
    }
    if ([topic isEqual:@"campus-device"]) {
        if (self.device) [self.device handle:payload reply:reply];
        else reply(@NO,nil);
        return;
    }
    if (reminders) {
        campusReminders(payload,reply);
        return;
    }
    if ([topic isEqual:@"campus-save"]) {
        BOOL saved = [self exportFile:payload];
        reply(@(saved), nil);
        if (!saved) {
            UIAlertController *alert = [UIAlertController alertControllerWithTitle:@"无法导出"
                message:@"请检查文件格式、大小和可用空间。" preferredStyle:UIAlertControllerStyleAlert];
            [alert addAction:[UIAlertAction actionWithTitle:@"好" style:UIAlertActionStyleDefault handler:nil]];
            [self presentViewController:alert animated:YES completion:nil];
        }
        return;
    }
    NSString *owner = @"uestc-campus-v1-[A-Za-z0-9+/]{43}=";
    BOOL automatic = [topic isEqual:@"campus-sync"];
    NSString *pattern = automatic ? [NSString stringWithFormat:@"(verify|auto):%@:20[0-9]{2}-20[0-9]{2}-[12]",owner]
                                  : [@"(schedule|[1-4]):" stringByAppendingString:owner];
    if ((!automatic && ![topic isEqual:@"campus-school"]) || payload.length > 100 || !campusMatches(payload,pattern)) {
        reply(nil, @"参数错误"); return;
    }
    NSArray *parts = [payload componentsSeparatedByString:@":"];
    BOOL silent = [parts[0] isEqual:@"auto"];
    __weak Campus *weak = self;
    self.school = [[School alloc] initWithAction:parts[0] owner:parts[1] term:automatic ? parts[2] : nil
        completion:^(NSString *result) {
            Campus *host = weak;
            School *child = host.school;
            host.school = nil;
            if (silent) {
                [child willMoveToParentViewController:nil];
                [child.view removeFromSuperview];
                [child removeFromParentViewController];
                reply(result,nil);
            } else {
                [child dismissViewControllerAnimated:YES completion:^{ reply(result,nil); }];
            }
        }];
    if (silent) {
        [self addChildViewController:self.school];
        UIView *page = self.school.view;
        page.frame = self.view.bounds;
        page.userInteractionEnabled = NO;
        page.accessibilityElementsHidden = YES;
        [self.view insertSubview:page atIndex:0];
        [self.school didMoveToParentViewController:self];
    } else {
        self.school.modalPresentationStyle = UIModalPresentationFullScreen;
        [self presentViewController:self.school animated:YES completion:nil];
    }
}

#if TARGET_OS_SIMULATOR
// CI exercises the packaged Node engine, authenticated dashboard and a rejected native command.
- (void)checkSimulator {
    if (![NSProcessInfo.processInfo.arguments containsObject:@"--campus-smoke"]) return;
    NSString *probe = @"const r=await fetch('/api/academic/route');"
        "const j=await r.json();let refused=false;"
        "try{await webkit.messageHandlers.campus.postMessage({topic:'campus-sync',payload:'invalid'})}catch{refused=true}"
        "const control=await webkit.messageHandlers.campus.postMessage({topic:'campus-device',payload:JSON.stringify({op:'status'})});"
        "const invalid=await webkit.messageHandlers.campus.postMessage({topic:'campus-device',payload:'{}'});"
        "return !!(refused && typeof control==='string' && control.startsWith('00/') && !invalid && r.ok && j.ok && document.getElementById('phoneLogin') && "
        "document.getElementById('btnSync') && window.__uestcState && window.__campusPorts?.length===3)";
    [self.web callAsyncJavaScript:probe arguments:@{} inFrame:nil inContentWorld:WKContentWorld.pageWorld
        completionHandler:^(id result,NSError *error){
            BOOL exports = validExportName(@"成电校园-周课表.png") && validExportName(@"uestc-exams.xlsx") && validExportName(@"campus-report.pdf") && validExportName(@"uestc-review.md") && validExportName(@"uestc-review.docx") &&
                !validExportName(@"../plan.json") && !validExportName(@"file.js");
            NSString *test = [School syncScript:@"async (term,report,signal) => {report(4); throw Error('verify')}"];
            [self.web callAsyncJavaScript:test arguments:@{@"term":@"test"} inFrame:nil
                inContentWorld:WKContentWorld.defaultClientWorld completionHandler:^(id data, NSError *failure) {
                    BOOL progress = [data isKindOfClass:NSDictionary.class] &&
                        [data[@"step"] isEqual:@4] && [data[@"value"] isEqual:@"verify"];
                    BOOL widget = [CampusWidgetBridge checkSharedContainer];
                    NSString *resultText = ([result isEqual:@YES] && exports && progress && widget) ? @"ok" : @"failed";
                    [resultText writeToURL:[self.root URLByAppendingPathComponent:@"smoke"]
                        atomically:YES encoding:NSUTF8StringEncoding error:nil];
                }];
        }];
}
#endif
@end

@interface SceneDelegate : UIResponder <UIWindowSceneDelegate>
@property(nonatomic,strong) UIWindow *window;
@property(nonatomic,strong) CampusDevice *device;
@end

@implementation SceneDelegate
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options {
    static Campus *campus;
    if (!campus) campus = [Campus new];
    self.window = [[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
    self.window.rootViewController = campus;
    self.device = [[CampusDevice alloc] initWithWindow:self.window];
    campus.device = self.device;
    [self.window makeKeyAndVisible];
    UIOpenURLContext *initial = options.URLContexts.anyObject;
    [self handleWidgetURL:initial.URL];
}
- (void)handleWidgetURL:(NSURL *)url {
    // No dynamic parameters or user data. Only the two read-only destinations
    // used by our widgets can be opened via a URL.
    NSString *page = nil;
    if ([url.absoluteString isEqualToString:@"uestc-campus://agenda"]) page = @"plan";
    if ([url.absoluteString isEqualToString:@"uestc-campus://exams"]) page = @"revision";
    if (!page) return;
    [NSUserDefaults.standardUserDefaults setObject:page forKey:@"campus.route"];
    [NSNotificationCenter.defaultCenter postNotificationName:@"CampusRoute" object:nil];
}
- (void)scene:(UIScene *)scene openURLContexts:(NSSet<UIOpenURLContext *> *)contexts {
    UIOpenURLContext *context = contexts.anyObject;
    if (contexts.count == 1) [self handleWidgetURL:context.URL];
}
- (void)sceneWillResignActive:(UIScene *)scene { [self.device inactive]; }
- (void)sceneDidEnterBackground:(UIScene *)scene { [self.device background]; }
- (void)sceneDidBecomeActive:(UIScene *)scene { [self.device activate]; }
@end

@interface AppDelegate : UIResponder <UIApplicationDelegate, UNUserNotificationCenterDelegate>
@end
@implementation AppDelegate
- (BOOL)application:(UIApplication *)application didFinishLaunchingWithOptions:(NSDictionary *)options {
    campusRegisterRefresh();
    UNUserNotificationCenter.currentNotificationCenter.delegate = self;
    return YES;
}
- (void)userNotificationCenter:(UNUserNotificationCenter *)center
        willPresentNotification:(UNNotification *)notification
          withCompletionHandler:(void (^)(UNNotificationPresentationOptions))completionHandler {
    completionHandler(UNNotificationPresentationOptionBanner | UNNotificationPresentationOptionSound);
}
@end

int main(int argc, char *argv[]) {
    @autoreleasepool {
        return UIApplicationMain(argc, argv, nil, NSStringFromClass(AppDelegate.class));
    }
}
