// Shared by the cached-data readers and the browser bundle.
export function examDay(value: unknown): string {
  const parts = /(?:^|\D)(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})(?!\d)/.exec(String(value));
  if (!parts) return '';
  const day = parts[1] + '-' + parts[2]!.padStart(2, '0') + '-' + parts[3]!.padStart(2, '0');
  const stamp = Date.parse(day + 'T00:00:00Z');
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === day ? day : '';
}

export function isActiveExam(exam: { status?: string }): boolean {
  return !/取消|作废/.test(exam.status ?? '');
}
