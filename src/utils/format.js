const VN_TZ = 'Asia/Ho_Chi_Minh';

const dateTimeParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: VN_TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const timeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: VN_TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

/** "10/11/2026 14:05" theo giờ Việt Nam. */
export function formatDateTime(value) {
  if (!value) return '—';
  const parts = Object.fromEntries(dateTimeParts.formatToParts(new Date(value)).map((p) => [p.type, p.value]));
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}`;
}

export function formatTime(value) {
  return value ? timeFmt.format(new Date(value)) : '';
}

export function formatNumber(value) {
  return Number(value ?? 0).toLocaleString('vi-VN');
}
