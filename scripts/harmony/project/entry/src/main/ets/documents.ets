import { common } from '@kit.AbilityKit';
import { fileIo as fs, picker } from '@kit.CoreFileKit';
import { util } from '@kit.ArkTS';

export async function selectFile(result: FileSelectorResult, context: common.UIAbilityContext): Promise<void> {
  const options = new picker.DocumentSelectOptions();
  options.maxSelectNumber = 1;
  const files = await new picker.DocumentViewPicker(context).select(options).catch((): string[] => []);
  result.handleFileList(files);
}

export async function saveFile(data: string, context: common.UIAbilityContext): Promise<boolean> {
  const index = data.indexOf('\n');
  if (index < 1 || index > 160 || data.length > 11200000) return false;
  const filename = data.substring(0, index);
  if (/[/\:\x00-\x1f]/.test(filename) || filename.startsWith('.')) return false;
  const bytes = new util.Base64Helper().decodeSync(data.substring(index + 1));
  if (bytes.byteLength > 8 * 1024 * 1024) return false;
  const options = new picker.DocumentSaveOptions();
  options.newFileNames = [filename];
  // ArkUI DocumentSaveOptions uses suffixes, not MIME filters. The content
  // is the original FileReader bytes for text/markdown or the Office archive.
  if (filename === 'uestc-review.md') options.fileSuffixChoices = ['Markdown|.md'];
  if (filename === 'uestc-review.docx') options.fileSuffixChoices = ['Word|.docx'];
  const files = await new picker.DocumentViewPicker(context).save(options);
  if (!files.length) return false;
  try {
    const file = await fs.open(files[0], fs.OpenMode.WRITE_ONLY | fs.OpenMode.TRUNC);
    try {
      const size = await fs.write(file.fd, bytes.buffer, { length: bytes.byteLength });
      if (size !== bytes.byteLength) throw new Error('Incomplete document');
      return true;
    } finally {
      await fs.close(file);
    }
  } catch {
    throw new Error('Cannot write selected file');
  }
}
