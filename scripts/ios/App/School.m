#import "Campus.h"

static NSString *const eams = @"eams.uestc.edu.cn";
static NSString *const home = @"https://eams.uestc.edu.cn/eams/home.action";
static BOOL allowedPage(NSURL *url) {
    return [url.scheme isEqual:@"https"] && !url.user && !url.password && !url.port &&
        ([url.host isEqual:eams] || [url.host isEqual:@"idas.uestc.edu.cn"]);
}
static BOOL academic(NSURL *url) {
    return allowedPage(url) && [url.host isEqual:eams] && [url.path hasPrefix:@"/eams/"];
}
static BOOL syncPage(NSURL *url) {
    return academic(url) && [@[@"/eams/home.action", @"/eams/courseTableForStd.action",
                         @"/eams/stdExamTable.action"] containsObject:url.path];
}

@interface School ()
@property(nonatomic,copy) NSString *action, *account, *term;
@property(nonatomic,copy) void (^completion)(NSString *);
@property(nonatomic,strong) WKWebView *web;
@property(nonatomic,strong) UILabel *guide, *host;
@property(nonatomic,strong) UIButton *read;
@property(nonatomic) BOOL silent, reading;
@property(nonatomic) NSUInteger page;
@end

@implementation School
- (instancetype)initWithAction:(NSString *)action owner:(NSString *)owner
                         term:(NSString *)term completion:(void (^)(NSString *))completion {
    if ((self = [super initWithNibName:nil bundle:nil])) {
        _action = [action copy];
        _account = [owner copy];
        _term = [term copy];
        _silent = [action isEqual:@"auto"];
        _completion = [completion copy];
    }
    return self;
}

- (void)viewDidLoad {
    [super viewDidLoad];
    self.view.backgroundColor = UIColor.systemBackgroundColor;
    WKWebViewConfiguration *config = [WKWebViewConfiguration new];
    // Dedicated persistent store per account. Never copy credentials to the native or Node client.
    NSString *raw = [self.account substringFromIndex:@"uestc-campus-v1-".length];
    NSData *digest = [[NSData alloc] initWithBase64EncodedString:raw options:0];
    if (digest.length != 32) {
        dispatch_async(dispatch_get_main_queue(), ^{ [self cancel]; });
        return;
    }
    NSUUID *profile = [[NSUUID alloc] initWithUUIDBytes:(const unsigned char *)digest.bytes];
    config.websiteDataStore = [WKWebsiteDataStore dataStoreForIdentifier:profile];
    self.web = [[WKWebView alloc] initWithFrame:CGRectZero configuration:config];
    self.web.navigationDelegate = self;
    self.web.allowsBackForwardNavigationGestures = !self.silent;
    if (self.silent) {
        [self.view addSubview:self.web];
        campusFill(self.web, self.view.safeAreaLayoutGuide);
    } else {
        [self setupToolbar];
    }
    __weak School *weak = self;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (self.silent ? 60LL : 590LL)*NSEC_PER_SEC),
                   dispatch_get_main_queue(), ^{ [weak finish:weak.term ? @"network" : @""]; });
    // Restrict subresources to HTTPS university origins as on Android.
    NSString *rules = @"[{\"trigger\":{\"url-filter\":\".*\"},\"action\":{\"type\":\"block\"}},"
        "{\"trigger\":{\"url-filter\":\"^https://[a-z0-9.-]+[.]uestc[.]edu[.]cn/\"},"
        "\"action\":{\"type\":\"ignore-previous-rules\"}}]";
    [WKContentRuleListStore.defaultStore compileContentRuleListForIdentifier:@"school-https-v1"
        encodedContentRuleList:rules completionHandler:^(WKContentRuleList *rule,NSError *error) {
            School *page = weak;
            if (!page.completion) return;
            if (!rule) { [page finish:page.term ? @"unavailable" : @""]; return; }
            [page.web.configuration.userContentController addContentRuleList:rule];
            NSString *url = page.silent ? home : @"https://eams.uestc.edu.cn/eams/login.action";
            [page.web loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:url]
                         cachePolicy:NSURLRequestReloadIgnoringLocalCacheData timeoutInterval:45]];
        }];
}
- (void)setupToolbar {
    UIButton *cancel = [UIButton buttonWithType:UIButtonTypeSystem];
    [cancel setTitle:@"关闭" forState:UIControlStateNormal];
    [cancel addTarget:self action:@selector(cancel) forControlEvents:UIControlEventTouchUpInside];
    self.read = [UIButton buttonWithType:UIButtonTypeSystem];
    BOOL schedule = [self.action isEqual:@"schedule"];
    NSString *title = self.term ? @"继续同步" : (schedule ? @"读取课表" : @"读取考表");
    [self.read setTitle:title forState:UIControlStateNormal];
    self.read.enabled = NO;
    [self.read addTarget:self action:@selector(readPage) forControlEvents:UIControlEventTouchUpInside];
    self.host = [UILabel new];
    self.host.textAlignment = NSTextAlignmentCenter;
    self.host.font = [UIFont systemFontOfSize:14 weight:UIFontWeightSemibold];
    self.host.adjustsFontSizeToFitWidth = YES;
    self.host.minimumScaleFactor = 0.7;
    self.host.text = eams;
    [self.host setContentHuggingPriority:UILayoutPriorityDefaultLow - 1 forAxis:UILayoutConstraintAxisHorizontal];
    UIStackView *bar = [[UIStackView alloc] initWithArrangedSubviews:@[cancel,self.host,self.read]];
    bar.spacing = 8;
    bar.layoutMarginsRelativeArrangement = YES;
    bar.layoutMargins = UIEdgeInsetsMake(2,14,2,14);
    [bar.heightAnchor constraintEqualToConstant:48].active = YES;
    self.guide = [UILabel new];
    self.guide.numberOfLines = 0;
    self.guide.font = [UIFont systemFontOfSize:14];
    self.guide.textColor = UIColor.secondaryLabelColor;
    self.guide.textAlignment = NSTextAlignmentCenter;
    if (self.term) self.guide.text = @"请使用同一学号完成学校验证，进入教务首页后自动同步。";
    else if (schedule) self.guide.text = @"打开本学期「我的课表」，选择全部周次后点读取。";
    else self.guide.text = [NSString stringWithFormat:@"打开「我的考试」，选择本学期%@后点读取。",
        @[@"期末考试",@"期中考试",@"补考",@"缓考"][self.action.integerValue - 1]];
    UIStackView *stack = [[UIStackView alloc] initWithArrangedSubviews:@[bar,self.guide,self.web]];
    stack.axis = UILayoutConstraintAxisVertical;
    stack.spacing = 6;
    [self.view addSubview:stack];
    campusFill(stack,self.view.safeAreaLayoutGuide);
}
- (void)webView:(WKWebView *)web decidePolicyForNavigationAction:(WKNavigationAction *)nav
 decisionHandler:(void (^)(WKNavigationActionPolicy))decision {
    NSURL *url = nav.request.URL;
    if (!nav.targetFrame || !allowedPage(url) ||
        (self.silent && nav.targetFrame.isMainFrame && !syncPage(url))) {
        decision(WKNavigationActionPolicyCancel);
        if (self.silent && nav.targetFrame.isMainFrame) [self finish:@"verify"];
        return;
    }
    decision(WKNavigationActionPolicyAllow);
}
- (void)webView:(WKWebView *)view didStartProvisionalNavigation:(WKNavigation *)navigation {
    self.page++;
    self.read.enabled = NO;
    self.reading = NO;
    self.host.text = allowedPage(view.URL) ? view.URL.host : @"正在加载";
}
- (void)webView:(WKWebView *)view didFinishNavigation:(WKNavigation *)navigation {
    if (!self.completion || !allowedPage(view.URL)) { [self cancel]; return; }
    self.host.text = view.URL.host;
    self.read.enabled = academic(view.URL);
    if (self.term && syncPage(view.URL)) [self readPage];
    else if (self.silent) [self finish:@"verify"];
}
- (void)webView:(WKWebView *)view didFailProvisionalNavigation:(WKNavigation *)nav withError:(NSError *)error {
    if (error.code != NSURLErrorCancelled) [self finish:self.term ? @"network" : @""];
}
- (void)webView:(WKWebView *)view didFailNavigation:(WKNavigation *)nav withError:(NSError *)error {
    if (error.code != NSURLErrorCancelled) [self finish:self.term ? @"network" : @""];
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)view {
    [self finish:self.term ? @"network" : @""];
}
- (void)readPage {
    if (!self.completion || self.reading || !academic(self.web.URL)) return;
    if (self.term && !syncPage(self.web.URL)) {
        [self.web loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:home]]];
        return;
    }
    self.read.enabled = NO;
    self.reading = YES;
    NSUInteger generation = self.page;
    NSString *source = campusScript(self.term ? @"sync-school" : @"read-table");
    if (!source) { [self finish:self.term ? @"unavailable" : @""]; return; }
    NSString *script;
    NSDictionary *arguments;
    if (self.term) {
        self.guide.text = @"正在同步本学期课表和各类考试安排…";
        script = [NSString stringWithFormat:
            @"try { return JSON.stringify(await (%@\n)(term)); } catch(e) {"
             "return ['identity','denied','verify','term','format'].includes(e.message)?e.message:'network'; }",source];
        arguments = @{@"term": self.term};
    } else {
        script = [NSString stringWithFormat:
            @"if(location.origin !== 'https://eams.uestc.edu.cn') return ''; return (%@\n)(schedule);",source];
        arguments = @{@"schedule": @([self.action isEqual:@"schedule"])};
    }
    __weak School *weak = self;
    [self.web callAsyncJavaScript:script arguments:arguments inFrame:nil inContentWorld:WKContentWorld.defaultClientWorld
        completionHandler:^(id value, NSError *error) {
            School *page = weak;
            if (!page.completion || page.page != generation) return;
            if (!academic(page.web.URL) || (page.term && !syncPage(page.web.URL)) ||
                ![value isKindOfClass:NSString.class] || [value length] > 160000) {
                [page finish:page.term ? @"format" : @""];
                return;
            }
            if (page.term && [value isEqual:@"verify"] && !page.silent) {
                page.reading = NO;
                page.read.enabled = YES;
                page.guide.text = @"请完成学校验证。若没有自动继续，请点「继续同步」。";
                return;
            }
            [page finish:value];
        }];
}
- (void)cancel { [self finish:self.term ? @"cancel" : @""]; }
- (void)finish:(NSString *)result {
    if (!self.completion) return;
    void (^done)(NSString *) = self.completion;
    self.completion = nil;
    self.web.navigationDelegate = nil;
    [self.web stopLoading];
    done(result);
}
@end
