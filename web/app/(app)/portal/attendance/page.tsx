import { notFound } from "next/navigation";
import { requireFamily } from "@/lib/auth";
import { supabase } from "@/lib/supabase/server";
import { monthOf, nextMonthStart } from "@/lib/att-history";
import { Card, PageHeader, LinkBtn, Stat, Grid, first, type SP } from "@/components/ui";

const NAME: Record<string, string> = { P: "Present", A: "Absent", L: "Late", LV: "Leave" };
const BOX: Record<string, string> = { P: "bg-teal-600/20 text-teal-800 dark:text-teal-200", A: "bg-red-600/25 text-red-700 dark:text-red-300 font-bold", L: "bg-amber-500/25 text-amber-800 dark:text-amber-200", LV: "bg-sky-600/25 text-sky-800 dark:text-sky-200" };
const shift = (month: string, d: number) => { const [y, m] = month.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + d, 1)).toISOString().slice(0, 7); };

// A parent sees the daily attendance of their own children only: row level security returns nothing else.
export default async function ChildAttendance({ searchParams }: { searchParams: SP }) {
  await requireFamily();
  const sp = await searchParams; const sb = await supabase();
  const { data: kids } = await sb.from("students").select("id,full_name,classes(name,section)").order("full_name");
  if (!kids?.length) notFound();
  const kid = kids.find((k) => k.id === first(sp.student)) ?? kids[0];
  const month = monthOf(first(sp.month));
  const [{ data: rows }, { data: all }] = await Promise.all([
    sb.from("attendance").select("date,status").eq("student_id", kid.id).gte("date", `${month}-01`).lt("date", nextMonthStart(month)),
    sb.from("attendance").select("status").eq("student_id", kid.id).limit(5000),
  ]);
  const by = new Map((rows ?? []).map((r) => [r.date, r.status]));
  const count = (s: string) => (rows ?? []).filter((r) => r.status === s).length;
  const taken = rows?.length ?? 0, pctMonth = taken ? Math.round((count("P") / taken) * 100) : null;
  const pctAll = all?.length ? Math.round((all.filter((a) => a.status === "P").length / all.length) * 100) : null;
  const [y, m] = month.split("-").map(Number); const days = new Date(Date.UTC(y, m, 0)).getUTCDate(); const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;   // Monday first
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const absent = (rows ?? []).filter((r) => r.status === "A" || r.status === "LV").map((r) => r.date).sort();
  const cls = kid.classes as unknown as { name: string; section: string } | null;
  const link = (extra: Record<string, string>) => `/portal/attendance?${new URLSearchParams({ student: kid.id, month, ...extra })}`;
  return (
    <>
      <PageHeader title="Daily attendance" sub={`${kid.full_name}${cls ? ` · ${cls.name}-${cls.section}` : ""}`}><LinkBtn href="/portal" ghost>Back</LinkBtn></PageHeader>
      {kids.length > 1 && <div className="mb-3 flex flex-wrap gap-2 text-sm">{kids.map((k) => <a key={k.id} href={`/portal/attendance?student=${k.id}&month=${month}`} className={`rounded-full border border-line px-3 py-1 ${k.id === kid.id ? "bg-brand text-white dark:text-black" : ""}`}>{k.full_name}</a>)}</div>}
      <Grid cols={4}><Stat label="This month" value={pctMonth === null ? "—" : pctMonth + "%"} /><Stat label="Present" value={count("P")} /><Stat label="Absent" value={count("A")} /><Stat label="Overall" value={pctAll === null ? "—" : pctAll + "%"} /></Grid>
      <Card className="mt-4">
        <div className="mb-3 flex items-center justify-between"><a className="rounded-lg border border-line px-3 py-1 text-sm" href={link({ month: shift(month, -1) })}>← {shift(month, -1)}</a><h2 className="font-semibold">{new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en", { month: "long", year: "numeric", timeZone: "UTC" })}</h2><a className="rounded-lg border border-line px-3 py-1 text-sm" href={link({ month: shift(month, 1) })}>{shift(month, 1)} →</a></div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="py-1 text-mute">{d}</div>)}
          {cells.map((d, i) => { if (!d) return <div key={i} />; const iso = `${month}-${String(d).padStart(2, "0")}`; const st = by.get(iso);
            return <div key={i} title={st ? NAME[st] : ""} className={`rounded-md py-2 ${st ? BOX[st] : "text-mute"}`}><div>{d}</div><div className="text-[10px] leading-none">{st ?? "·"}</div></div>; })}</div>
        <div className="mt-3 flex flex-wrap gap-3 text-xs text-mute"><span><b className="text-teal-700 dark:text-teal-300">P</b> present</span><span><b className="text-red-600">A</b> absent</span><span><b className="text-amber-600">L</b> late</span><span><b className="text-sky-600">LV</b> leave</span><span>· not recorded (Sundays and holidays)</span></div>
      </Card>
      {absent.length > 0 && <Card className="mt-4"><h2 className="mb-2 font-semibold">Days missed this month</h2><div className="flex flex-wrap gap-2 text-sm">{absent.map((d) => <span key={d} className="rounded border border-line px-2 py-1">{d} · {NAME[by.get(d)!]}</span>)}</div></Card>}
    </>
  );
}
