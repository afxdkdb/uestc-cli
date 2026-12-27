import { webview } from '@kit.ArkWeb';
import { common } from '@kit.AbilityKit';
import { localPage } from '../runtime';
import { selectFile, saveFile } from '../documents';

@Entry
@Component
struct Index {
  @State private failure: boolean = false;
  @State private loading: boolean = true;
  private page: webview.WebviewController = new webview.WebviewController();
  private origin: string = '';
  private saving: boolean = false;
  private port: webview.WebMessagePort | undefined;
  private context: common.UIAbilityContext = this.getUIContext().getHostContext() as common.UIAbilityContext;

  private async open(): Promise<void> {
    try {
      const session = await localPage(this.context);
      this.origin = session.base;
      webview.WebCookieManager.configCookieSync(this.origin + '/', session.cookie, false, true);
      this.page.loadUrl(this.origin + '/');
    } catch {
      this.failure = true;
    }
  }

  private intercept(req: WebResourceRequest): boolean {
    const url = req.getRequestUrl();
    if (url === 'about:blank' || (this.origin && url.startsWith(this.origin + '/'))) return false;
    if (req.isMainFrame() && url.startsWith('https://') && req.isRequestGesture()) {
      this.context.openLink(url).catch(() => {
        this.toast('未找到可用浏览器');
      });
    }
    return true;
  }

  private connected(url: string): void {
    try {
      if (!this.origin || url !== this.origin + '/') return;
      this.loading = false;
      if (this.page.getUrl() !== url) return;
      this.closePort();
      const ports = this.page.createWebMessagePorts();
      this.port = ports[0];
      ports[0].onMessageEvent(async (data) => {
        if (this.saving || typeof data !== 'string' || this.page.getUrl() !== url) return;
        this.saving = true;
        try {
          if (await saveFile(data, this.context)) {
            this.toast('文件已保存');
          }
        } catch {
          this.toast('未保存文件');
        } finally {
          this.saving = false;
        }
      });
      this.page.postMessage('campus-save', [ports[1]], this.origin);
    } catch {
      this.closePort();
      this.toast('系统文件保存暂不可用');
    }
  }

  private toast(message: string): void {
    try {
      this.getUIContext().getPromptAction().showToast({ message: message });
    } catch {
      // The ability may have left the foreground while the system picker was open.
    }
  }

  private closePort(): void {
    try {
      this.port?.close();
    } catch {
      // The renderer may already have released the port.
    }
    this.port = undefined;
  }

  aboutToDisappear(): void {
    this.closePort();
  }

  onBackPress(): boolean {
    try {
      if (!this.failure && !this.loading && this.page.accessBackward()) {
        this.page.backward();
        return true;
      }
    } catch {
      this.failure = true;
    }
    return false;
  }

  build() {
    Stack() {
      if (!this.failure) {
        Web({ src: 'about:blank', controller: this.page })
          .width('100%').height('100%')
          .javaScriptAccess(true)
          .domStorageAccess(true)
          .fileAccess(false)
          .multiWindowAccess(false)
          .onControllerAttached(() => { this.open(); })
          .onOverrideUrlLoading((req) => this.intercept(req))
          .onPageEnd((event) => { this.connected(event.url); })
          .onRenderExited(() => { this.failure = true; })
          .onErrorReceive((event) => {
            if (event.request.isMainFrame()) this.failure = true;
          })
          .onShowFileSelector((event) => {
            if (this.origin && this.page.getUrl() === this.origin + '/') {
              selectFile(event.result, this.context);
            } else {
              event.result.handleFileList([]);
            }
            return true;
          })
      }
      if (this.loading || this.failure) {
        Column({ space: 15 }) {
          Image($r('app.media.campus')).width(74).height(74)
          Text('成电校园').fontColor('#1A2342').fontSize(25).fontWeight(FontWeight.Bold)
          if (this.failure) {
            Text('本机服务未能启动，请重试或重新打开应用。')
              .fontColor('#566482').fontSize(14).textAlign(TextAlign.Center)
            Button('重新连接').backgroundColor('#6554DE').onClick(() => {
              this.loading = true;
              this.failure = false;
            })
          } else {
            LoadingProgress().width(28).height(28).color('#6554DE')
          }
        }.width('100%').height('100%').justifyContent(FlexAlign.Center)
          .padding(24).backgroundColor('#F6F7FC')
      }
    }.width('100%').height('100%')
  }
}
