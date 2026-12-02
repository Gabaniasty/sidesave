const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export const money = (n: number | undefined) => (n === undefined ? '—' : usd.format(n));

export const playtime = (min: number | undefined) => {
  if (min === undefined) return '—';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h} h ${m.toString().padStart(2, '0')} min`;
};

const dt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export const when = (iso: string | undefined) => (iso ? dt.format(new Date(iso)) : '—');

export const slotName = (index: number) => (index === 0 ? 'Autosave' : `Slot ${index}`);

/** Accepts "1,500,000", "$1.5m", "250k". Returns undefined for empty or invalid input. */
export function parseMoney(input: string): number | undefined {
  const s = input.trim().toLowerCase().replace(/[$,\s]/g, '');
  if (!s) return undefined;
  const m = s.match(/^(\d+(?:\.\d+)?)([km]?)$/);
  if (!m) return undefined;
  const mult = m[2] === 'm' ? 1_000_000 : m[2] === 'k' ? 1_000 : 1;
  return Math.round(parseFloat(m[1]) * mult);
}
