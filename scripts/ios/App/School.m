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
@property(nonatomic) NSUInteger page, step;
@property(nonatomic,copy) NSString *verificationPath;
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
    self.web.inspectable = NO;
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
    if (!self.silent && nav.targetFrame.isMainFrame && nav.navigationType == WKNavigationTypeLinkActivated &&
        [url.absoluteString isEqual:@"http://eams.uestc.edu.cn/eams/login.action"]) {
        decision(WKNavigationActionPolicyCancel);
        [web loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:@"https://eams.uestc.edu.cn/eams/login.action"]]];
        return;
    }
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
    self.verificationPath = nil;
    if (self.term) [self.read setTitle:@"继续同步" forState:UIControlStateNormal];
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
+ (NSString *)syncScript:(NSString *)source {
    return [NSString stringWithFormat:
        // Bind only this reader's requests to the progress timer and cancellation signal.
        // Never change window.fetch or install a message handler on the school page.
        @"const job = {step:0, controller:new AbortController()}; window.campusRead=job;"
         "let count=0;const request=(url,options)=>{"
         "job.step=Math.max(job.step,Math.min(9,++count));"
         "return window.fetch(url,{...options,signal:job.controller.signal});};"
         "try { const read=((fetch)=>(%@\n))(request);"
         "return {value:JSON.stringify(await read(term,n=>job.step=n,job.controller.signal)),step:job.step}; } catch(e) {"
         "return {step:job.step,value:['identity','denied','verify','incomplete','term','format'].includes(e.message)?e.message:'network'}; }"
         "finally { if(window.campusRead===job)delete window.campusRead; }",source];
}
- (void)readPage {
    if (!self.completion || !academic(self.web.URL)) return;
    if (self.reading) {
        if (self.term) [self interrupt:@"已停止同步，本地安排未变。"];
        return;
    }
    if (self.verificationPath) {
        NSString *url = [@"https://eams.uestc.edu.cn/eams/" stringByAppendingString:self.verificationPath];
        self.verificationPath = nil;
        [self.web loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:url]]];
        return;
    }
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
        self.step = 0;
        [self.read setTitle:@"停止同步" forState:UIControlStateNormal];
        self.read.enabled = YES;
        [self updateProgress:0];
        script = [School syncScript:source];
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
            if (page.term && [value isKindOfClass:NSDictionary.class]) {
                [page updateProgress:[value[@"step"] unsignedIntegerValue]];
                value = value[@"value"];
            }
            if (!academic(page.web.URL) || (page.term && !syncPage(page.web.URL)) ||
                ![value isKindOfClass:NSString.class] || [value length] > 160000) {
                [page finish:page.term ? @"format" : @""];
                return;
            }
            if (page.term && !page.silent && ![value hasPrefix:@"{"] && ![value isEqual:@"denied"]) {
                [page retry:value];
                return;
            }
            [page finish:value];
        }];
    if (self.term) {
        [self poll:generation];
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 48LL*NSEC_PER_SEC), dispatch_get_main_queue(), ^{
            if (weak.reading && weak.page == generation) [weak interrupt:@"同步超时，本地安排未变。"];
        });
    }
}
- (NSString *)stepTitle {
    return @[@"连接教务网页",@"核对学号",@"确认学期",@"打开课表",@"读取课表",@"读取期末考试",
             @"读取期中考试",@"读取补考",@"读取缓考",@"复核学号"][self.step];
}
- (void)updateProgress:(NSUInteger)step {
    if (step > 9 || step < self.step) return;
    self.step = step;
    self.guide.text = [NSString stringWithFormat:@"正在%@（%lu/9）…",self.stepTitle,(unsigned long)step];
    NSUInteger generation = self.page;
    __weak School *weak = self;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 15LL*NSEC_PER_SEC), dispatch_get_main_queue(), ^{
        School *page = weak;
        if (page.reading && page.page == generation && page.step == step)
            [page interrupt:[page.stepTitle stringByAppendingString:@"超时，请检查网络后重试。"]];
    });
}
- (void)poll:(NSUInteger)generation {
    __weak School *weak = self;
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, NSEC_PER_SEC/2), dispatch_get_main_queue(), ^{
        if (!weak.completion || !weak.reading || weak.page != generation) return;
        [weak.web evaluateJavaScript:@"window.campusRead?.step" inFrame:nil
            inContentWorld:WKContentWorld.defaultClientWorld completionHandler:^(id n,NSError *error) {
                School *page = weak;
                if (!page.completion || !page.reading || page.page != generation) return;
                if ([n isKindOfClass:NSNumber.class] && [n unsignedIntegerValue] > page.step)
                    [page updateProgress:[n unsignedIntegerValue]];
                [page poll:generation];
            }];
    });
}
- (void)interrupt:(NSString *)reason {
    [self.web evaluateJavaScript:@"window.campusRead?.controller.abort()" inFrame:nil
        inContentWorld:WKContentWorld.defaultClientWorld completionHandler:nil];
    if (self.silent) { [self finish:@"network"]; return; }
    [self retry:@"network"];
    self.guide.text = reason;
}
- (void)retry:(NSString *)reason {
    self.page++;  // Ignore late callbacks, including a previous request's timeout.
    self.reading = NO;
    NSString *title = @"重新同步";
    self.guide.text = [self.stepTitle stringByAppendingString:
        [reason isEqual:@"network"] ? @"未完成，请检查网络后重试。" : @"时数据不完整，请核对账号和学期。"];
    if ([reason isEqual:@"incomplete"]) {
        self.guide.text = @"暂未收到完整数据（HTTP 202）。本地安排未变，请稍后重试。";
    }
    if ([reason isEqual:@"verify"]) {
        if (self.step == 0) title = @"继续同步";
        else if (self.step >= 2 && self.step <= 4) {
            title = @"打开课表";
            self.verificationPath = @"courseTableForStd.action";
        } else if (self.step >= 5 && self.step <= 8) {
            title = @"打开考表";
            self.verificationPath = @"stdExamTable.action";
        } else {
            title = @"学校登录";
            self.verificationPath = @"login.action";
        }
        self.guide.text = [NSString stringWithFormat:@"学校要求验证。请按校方提示操作，点「%@」继续。",title];
    }
    [self.read setTitle:title forState:UIControlStateNormal];
    self.read.enabled = academic(self.web.URL);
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
