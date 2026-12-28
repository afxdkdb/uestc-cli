import { webview } from '@kit.ArkWeb';
import { common } from '@kit.AbilityKit';
import { authenticate, handleNative, protect } from '../native/Device';
import { store } from '../native/LocalData';
import { localPage } from '../runtime';
import { selectFile, saveFile } from '../documents';

// Close the frontmost UI before asking ArkWeb to navigate its document history.
const CLOSE_OVERLAY = `(() => {
  const menu = document.querySelector('.cselect.is-open .cselect-trigger');
  if (menu) { menu.click(); return true; }
  const dialog = document.querySelector('#confirmDialog[open]') ||
    document.activeElement?.closest('dialog[open]') || document.querySelector('dialog[open]');
  if (dialog) {
    if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
    return true;
  }
  const assistant = document.querySelector('#campusAssistant:not([hidden])');
  if (assistant || document.querySelector('.popover:not([hidden]), #courseDrawer.show, #libDetailDrawer.show')) {
    (assistant || document).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return true;
  }
  return false;
})()`;

@Entry
@Component
struct Index {
  @State private failure: boolean = false;
  @State private loading: boolean = true;
  private page: webview.WebviewController = new webview.WebviewController();
  private origin: string = '';
  private goingBack: boolean = false;
  private saving: boolean = false;
  private port: webview.WebMessagePort | undefined;
  private context: common.UIAbilityContext = this.getUIContext().getHostContext() as common.UIAbilityContext;

  private nativePort: webview.WebMessagePort | undefined;
  private queue: Promise<void> = Promise.resolve();
  @State private gated: boolean = true;
  @State private authenticating: boolean = false;
  @StorageLink('campusVisible') @Watch('visibilityChanged') private visibleApp: boolean = true;
  @StorageLink('campusTarget') @Watch('routeChanged') private target: string = '';

  aboutToAppear(): void {
    this.unlock();
  }

  private visibilityChanged(): void {
    if (!this.visibleApp) {
      try {
        if (store(this.context).getSync('lock', false) === true) this.gated = true;
      } catch {
        this.gated = true;
      }
      return;
    }
    if (this.gated) this.unlock();
    else this.routeChanged();
  }

  private async unlock(): Promise<void> {
    if (this.authenticating || !this.visibleApp) return;
    this.authenticating = true;
    try {
      const db = store(this.context);
      if (db.getSync('capture', false) === true) await protect(this.context, true);
      if (db.getSync('lock', false) === true && !await authenticate(this.context)) return;
      if (!this.visibleApp) return;
      this.gated = false;
      this.routeChanged();
    } catch {
      this.toast('暂时无法解锁，请检查设备的隐私与身份验证设置。');
    } finally {
      this.authenticating = false;
    }
  }

  private routeChanged(): void {
    if (!this.nativePort || this.gated || !this.visibleApp || !['plan', 'room', 'revision'].includes(this.target)) return;
    if (!this.isDashboard(this.page.getUrl())) return;
    this.nativePort.postMessageEvent('route:' + this.target);
    this.target = '';
  }

  private bindNative(): void {
    const ports = this.page.createWebMessagePorts();
    const native = ports[0];
    this.nativePort = native;
    native.onMessageEvent((data) => {
      if (typeof data !== 'string' || native !== this.nativePort || !this.isDashboard(this.page.getUrl())) return;
      this.queue = this.queue.then(async () => {
        if (native !== this.nativePort || !this.isDashboard(this.page.getUrl())) return;
        const reply = await handleNative(this.context, data).catch(() => 'failed');
        if (native === this.nativePort) native.postMessageEvent(reply);
      }).catch(() => {});
    });
    this.page.postMessage('campus-harmony', [ports[1]], this.origin);
    this.routeChanged();
  }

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

  // A tab change only adds a hash to the same dashboard document.
  private isDashboard(url: string): boolean {
    return this.origin.length > 0 && (url === this.origin + '/' || url.startsWith(this.origin + '/#/'));
  }

  private connected(url: string): void {
    try {
      if (!this.isDashboard(url)) return;
      this.loading = false;
      if (!this.isDashboard(this.page.getUrl())) return;
      this.closePort();
      const ports = this.page.createWebMessagePorts();
      this.port = ports[0];
      ports[0].onMessageEvent(async (data) => {
        if (this.saving || typeof data !== 'string' || !this.isDashboard(this.page.getUrl())) return;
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
    try {
      if (this.isDashboard(this.page.getUrl())) this.bindNative();
    } catch {
      this.toast('系统提醒和卡片暂不可用');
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
    try {
      this.nativePort?.close();
    } catch {}
    this.nativePort = undefined;
  }

  aboutToDisappear(): void {
    this.closePort();
  }

  private async goBack(): Promise<void> {
    try {
      const current = this.page.getUrl();
      if (this.isDashboard(current)) {
        const handled = await this.page.runJavaScript(CLOSE_OVERLAY);
        if (handled === 'true' || this.page.getUrl() !== current) return;
        // The initial about:blank is also a history entry. Never navigate back to it.
        const history = this.page.getBackForwardEntries();
        if (history.currentIndex > 0 && this.isDashboard(history.getItemAtIndex(history.currentIndex - 1).historyUrl)) {
          this.page.backward();
          return;
        }
      }
      await this.context.moveAbilityToBackground();
    } catch {
      this.toast('暂时无法返回，请重试');
    } finally {
      this.goingBack = false;
    }
  }

  onBackPress(): boolean {
    if (this.gated || this.loading || this.failure) return false;
    if (!this.goingBack) {
      this.goingBack = true;
      this.goBack();
    }
    return true;
  }

  build() {
    Stack() {
      if (!this.failure && (!this.gated || this.origin.length > 0)) {
        Web({ src: 'about:blank', controller: this.page })
          .width('100%').height('100%')
          .visibility(this.gated ? Visibility.Hidden : Visibility.Visible)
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
            if (this.isDashboard(this.page.getUrl())) {
              selectFile(event.result, this.context);
            } else {
              event.result.handleFileList([]);
            }
            return true;
          })
      }
      if (this.gated) {
        Column({ space: 18 }) {
          Image($r('app.media.campus')).width(64).height(64)
          Text('成电校园').fontSize(22).fontWeight(FontWeight.Bold).fontColor('#1A2342')
          Button(this.authenticating ? '正在验证' : '解锁应用').enabled(!this.authenticating)
            .backgroundColor('#6554DE').onClick(() => { this.unlock(); })
        }.width('100%').height('100%').justifyContent(FlexAlign.Center).backgroundColor('#F6F7FC')
      } else if (this.loading || this.failure) {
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
