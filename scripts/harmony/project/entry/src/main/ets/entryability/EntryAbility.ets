import { UIAbility, Want } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { isCampusShortcut } from '../native/LocalData';

export default class EntryAbility extends UIAbility {
  onCreate(want: Want): void {
    this.onNewWant(want);
  }

  onNewWant(want: Want): void {
    const target = want.parameters?.['campusTarget'];
    if (typeof target === 'string' && isCampusShortcut(target)) {
      AppStorage.setOrCreate('campusTarget', target);
    }
  }

  onForeground(): void {
    AppStorage.setOrCreate('campusVisible', true);
  }

  onBackground(): void {
    AppStorage.setOrCreate('campusVisible', false);
  }

  async onWindowStageCreate(stage: window.WindowStage): Promise<void> {
    try {
      await stage.loadContent('pages/Index');
    } catch {
      hilog.error(0, 'Campus', 'Unable to open the campus window');
    }
  }
}
