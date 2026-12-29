/**
 * Shared timezone-safe date, coordinate, and URL safety helpers.
 */

export function toLocalISO(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysISO(startStr, days) {
  if (!startStr) return '';
  const d = new Date(`${startStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return startStr;
  d.setDate(d.getDate() + Math.max(0, (Number(days) || 1) - 1));
  return toLocalISO(d);
}

export function isValidCoord(lat, lon) {
  if (lat === null || lat === undefined || lat === '') return false;
  if (lon === null || lon === undefined || lon === '') return false;
  const la = Number(lat);
  const lo = Number(lon);
  if (!Number.isFinite(la) || !Number.isFinite(lo)) return false;
  if (la < -90 || la > 90 || lo < -180 || lo > 180) return false;
  return !(la === 0 && lo === 0);
}

export function isSafeHttpUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  return /^https?:\/\/.+/i.test(trimmed);
}
