import { WorkSchedulerExtensionAbility, workScheduler } from '@kit.BackgroundTasksKit';
import { store } from './LocalData';
import { applyAlarms } from './Alarms';

// The scheduler only replenishes local timers. No network or web runtime.
export default class AgendaWork extends WorkSchedulerExtensionAbility {
  onWorkStart(work: workScheduler.WorkInfo): void {
    if (work.workId !== 221 || store(this.context).getSync('refresh', false) !== true) return;
    applyAlarms(this.context).catch(() => {});
  }

  onWorkStop(_work: workScheduler.WorkInfo): void {}
}
