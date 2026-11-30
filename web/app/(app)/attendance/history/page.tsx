import { guard } from "@/lib/auth";
import { supabase } from "@/lib/supabase/server";
import { monthOf, monthDays, nextMonthStart, TONE } from "@/lib/att-history";
import { Card, PageHeader, LinkBtn, Table, Badge, first, today, type SP } from "@/components/ui";

const LABEL: Record<string, string> = { P: "P", A: "A", L: "L", LV: "LV" };

export default async function AttendanceHistory({ searchParams }: { searchParams: SP }) {
  await guard("attendance");   // principal, vice principal and head office see every class; a teacher only their own (row level security)
  const sp = await searchParams; const sb = await supabase();
  const month = monthOf(first(sp.month)); const day = first(sp.date) || today();
  const { data: classes } = await sb.from("classes").select("id,name,section").order("name").order("section");
  const cls = first(sp.class_id) || classes?.[0]?.id || "";
  const days = monthDays(month);
  const [{ data: studs }, { data: att }, { data: dayRows }] = await Promise.all([
    sb.from("students").select("id,admission_no,full_name,roll_no").eq("class_id", cls).eq("status", "active").order("roll_no").order("full_name"),
    sb.from("attendance").select("student_id,date,status").eq("class_id", cls).gte("date", `${month}-01`).lt("date", nextMonthStart(month)).limit(20000),
    sb.from("attendance").select("class_id,status").eq("date", day).limit(20000),
  ]);
  const grid = new Map<string, string>((att ?? []).map((a) => [`${a.student_id}|${a.date}`, a.status]));
  const marked = days.filter((d) => (att ?? []).some((a) => a.date === d));   // days when attendance was taken for this class
  const summary = (classes ?? []).map((c) => { const r = (dayRows ?? []).filter((x) => x.class_id === c.id); const n = (s: string) => r.filter((x) => x.status === s).length; return { c, total: r.length, P: n("P"), A: n("A"), L: n("L"), LV: n("LV") }; });
  const cur = classes?.find((c) => c.id === cls);
  return (
    <>
      <PageHeader title="Attendance history" sub="Every day saved in the database. Choose a class and month, or see all classes for one day."><LinkBtn href="/attendance" ghost>Back to marking</LinkBtn></PageHeader>
      <Card>
        <h2 className="mb-2 font-semibold">All classes on one day</h2>
        <form className="mb-3 flex items-end gap-2"><input type="hidden" name="class_id" value={cls} /><input type="hidden" name="month" value={month} /><input type="date" name="date" defaultValue={day} className="max-w-[12rem]" /><button className="rounded-lg border border-line px-4 py-2 text-sm">Show</button></form>
        <Table head={["Class", "Present", "Absent", "Late", "Leave", "Taken?"]} empty={summary.length ? undefined : "No classes."}>
          {summary.map(({ c, total, P, A, L, LV }) => <tr key={c.id}><td className="font-medium">{c.name}-{c.section}</td><td>{P}</td><td className={A ? "font-bold text-red-600" : ""}>{A}</td><td>{L}</td><td>{LV}</td><td>{total ? <Badge>{Math.round((P / total) * 100)}% present</Badge> : <Badge tone="warn">not taken</Badge>}</td></tr>)}
        </Table>
      </Card>
      <Card className="mt-4">
        <h2 className="mb-2 font-semibold">Month by class{cur ? ` · ${cur.name}-${cur.section}` : ""}</h2>
        <form className="mb-3 flex flex-wrap items-end gap-2"><select name="class_id" defaultValue={cls} className="max-w-[12rem]">{(classes ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}-{c.section}</option>)}</select>
          <input type="month" name="month" defaultValue={month} className="max-w-[12rem]" /><input type="hidden" name="date" value={day} /><button className="rounded-lg border border-line px-4 py-2 text-sm">Show</button>
          <a href={`/api/attendance/export?type=students&class_id=${cls}&month=${month}`} className="rounded-lg border border-line px-4 py-2 text-sm">⬇ Download CSV</a></form>
        {!studs?.length ? <p className="text-sm text-mute">No students.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr className="text-left text-mute"><th className="sticky left-0 bg-card pr-3">Student</th>{marked.map((d) => <th key={d} className="px-1 text-center">{d.slice(8)}</th>)}<th className="px-2">P</th><th className="px-2">A</th><th className="px-2">%</th></tr></thead><tbody>
            {studs.map((s) => { const cells = marked.map((d) => grid.get(`${s.id}|${d}`) ?? ""); const p = cells.filter((x) => x === "P").length, a = cells.filter((x) => x === "A").length, n = cells.filter(Boolean).length;
              return <tr key={s.id} className="border-t border-line"><td className="sticky left-0 whitespace-nowrap bg-card pr-3 font-medium">{s.full_name}</td>{cells.map((x, i) => <td key={i} className={`px-1 text-center ${TONE[x] ?? "text-mute"}`}>{LABEL[x] ?? "·"}</td>)}<td className="px-2">{p}</td><td className="px-2">{a}</td><td className="px-2 font-semibold">{n ? Math.round((p / n) * 100) + "%" : "—"}</td></tr>; })}
          </tbody></table>{!marked.length && <p className="mt-2 text-sm text-mute">No attendance was taken in this month.</p>}</div>)}
        <p className="mt-2 text-xs text-mute">P present · A absent · L late · LV leave · · not recorded. Sundays are skipped.</p>
      </Card>
    </>
  );
}
