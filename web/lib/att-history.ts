// Shared helpers for the attendance history pages and CSV export.
export const monthOf = (v?: string) => (v && /^\d{4}-\d{2}$/.test(v) ? v : new Date().toISOString().slice(0, 7));
export function monthDays(month: string): string[] {   // every date of the month except Sundays, up to today
  const [y, m] = month.split("-").map(Number); const last = new Date(Date.UTC(y, m, 0)).getUTCDate(); const now = new Date().toISOString().slice(0, 10);
  const out: string[] = [];
  for (let d = 1; d <= last; d++) { const iso = `${month}-${String(d).padStart(2, "0")}`; if (new Date(iso + "T00:00:00Z").getUTCDay() !== 0 && iso <= now) out.push(iso); }
  return out;
}
export const TONE: Record<string, string> = { P: "text-teal-700 dark:text-teal-300", A: "text-red-600 font-bold", L: "text-amber-600 font-semibold", LV: "text-sky-600 font-semibold" };
export const csvCell = (v: unknown) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
/** First day of the next month, for an exclusive upper bound (so 30-day months and February work). */
export const nextMonthStart = (month: string) => { const [y, m] = month.split("-").map(Number); return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10); };
