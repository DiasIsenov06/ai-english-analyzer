const kazakhMonths = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];

// Some browser ICU builds return M11/M12 for Kazakh month names. Keep the
// wording explicit while Intl still provides the correct Kazakhstan date/time.
export function communityDate(value: string, { year = true, time = false }: { year?: boolean; time?: boolean } = {}) {
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value + 'T12:00:00Z' : value);
  if (Number.isNaN(date.getTime())) return '—';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Qyzylorda', day: 'numeric', month: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value ?? '';
  const label = [part('day'), kazakhMonths[Number(part('month')) - 1], year ? part('year') : ''].filter(Boolean).join(' ');
  return label + (time ? ', ' + part('hour') + ':' + part('minute') : '');
}
