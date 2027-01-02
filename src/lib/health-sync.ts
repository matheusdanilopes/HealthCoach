// Values sent by the iPhone Shortcut (Apple Health → POST /api/health-sync).
// Shortcuts format numbers by the phone's locale and may send text, units or
// decimals, so both fields are parsed leniently and range-checked.

const THOUSANDS = /^\d{1,3}([.,\s]\d{3})+$/;

export function parseHealthSteps(value: unknown): number | null {
  const text = String(value ?? '').replace(/[^\d.,\s]/g, '').trim();
  if (!text) return null;
  const n = Math.round(Number(THOUSANDS.test(text) ? text.replace(/[.,\s]/g, '') : text.replace(',', '.')));
  return Number.isInteger(n) && n > 0 && n <= 200_000 ? n : null;
}

export function parseHealthWeight(value: unknown): number | null {
  const text = String(value ?? '').replace(/[^\d.,]/g, '').replace(',', '.');
  const n = Math.round(Number(text) * 10) / 10;
  return text && Number.isFinite(n) && n >= 20 && n < 500 ? n : null;
}
