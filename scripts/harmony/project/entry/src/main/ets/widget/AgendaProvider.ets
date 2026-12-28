import { Want } from '@kit.AbilityKit';
import { formBindingData, FormExtensionAbility, formInfo, formProvider } from '@kit.FormKit';
import { store } from '../native/LocalData';
import { renderCard } from '../native/Cards';

export default class AgendaProvider extends FormExtensionAbility {
  onAddForm(want: Want): formBindingData.FormBindingData {
    const id = String(want.parameters?.[formInfo.FormParam.IDENTITY_KEY] ?? '');
    if (id) {
      const db = store(this.context);
      const ids = db.getSync('cardIds', []) as string[];
      if (!ids.includes(id)) {
        ids.push(id);
        db.putSync('cardIds', ids);
        db.flushSync();
      }
    }
    return renderCard(this.context);
  }

  onUpdateForm(formId: string): void {
    formProvider.updateForm(formId, renderCard(this.context)).catch(() => {});
  }

  onRemoveForm(formId: string): void {
    const db = store(this.context);
    const ids = db.getSync('cardIds', []) as string[];
    const remaining = ids.filter((item: string) => item !== formId);
    if (remaining.length) db.putSync('cardIds', remaining);
    else db.deleteSync('cardIds');
    db.flushSync();
  }
}
