import { guard, scopeCampusId } from "@/lib/auth";
import { supabase } from "@/lib/supabase/server";
import { monthOf, monthDays, nextMonthStart, TONE } from "@/lib/att-history";
import { Card, PageHeader, LinkBtn, first, type SP } from "@/components/ui";

const LABEL: Record<string, string> = { P: "P", A: "A", L: "LV" };   // staff "L" means leave

export default async function StaffAttendanceHistory({ searchParams }: { searchParams: SP }) {
  await guard("staff_attendance");   // HR, vice principal, principal and head office. Teachers have no access (row level security).
  const sp = await searchParams; const sb = await supabase(); const month = monthOf(first(sp.month)); const campus = await scopeCampusId();
  let q = sb.from("staff").select("id,full_name,designation").neq("status", "resigned").order("full_name"); if (campus) q = q.eq("campus_id", campus);
  const [{ data: staff }, { data: att }] = await Promise.all([q, sb.from("staff_attendance").select("staff_id,date,status").gte("date", `${month}-01`).lt("date", nextMonthStart(month)).limit(20000)]);
  const days = monthDays(month); const marked = days.filter((d) => (att ?? []).some((a) => a.date === d));
  const grid = new Map<string, string>((att ?? []).map((a) => [`${a.staff_id}|${a.date}`, a.status]));
  return (
    <>
      <PageHeader title="Staff attendance history" sub="Saved day by day. Visible to HR, the vice principal and the principal."><LinkBtn href="/staff-attendance" ghost>Back to marking</LinkBtn></PageHeader>
      <Card>
        <form className="mb-3 flex flex-wrap items-end gap-2"><input type="month" name="month" defaultValue={month} className="max-w-[12rem]" /><button className="rounded-lg border border-line px-4 py-2 text-sm">Show</button>
          <a href={`/api/attendance/export?type=staff&month=${month}`} className="rounded-lg border border-line px-4 py-2 text-sm">⬇ Download CSV</a></form>
        {!staff?.length ? <p className="text-sm text-mute">No staff.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr className="text-left text-mute"><th className="sticky left-0 bg-card pr-3">Staff</th>{marked.map((d) => <th key={d} className="px-1 text-center">{d.slice(8)}</th>)}<th className="px-2">P</th><th className="px-2">A</th><th className="px-2">Leave</th></tr></thead><tbody>
            {staff.map((s) => { const cells = marked.map((d) => grid.get(`${s.id}|${d}`) ?? "");
              return <tr key={s.id} className="border-t border-line"><td className="sticky left-0 whitespace-nowrap bg-card pr-3 font-medium">{s.full_name}<div className="text-[10px] font-normal text-mute">{s.designation}</div></td>{cells.map((x, i) => <td key={i} className={`px-1 text-center ${x === "L" ? TONE.LV : TONE[x] ?? "text-mute"}`}>{LABEL[x] ?? "·"}</td>)}<td className="px-2">{cells.filter((x) => x === "P").length}</td><td className="px-2">{cells.filter((x) => x === "A").length}</td><td className="px-2">{cells.filter((x) => x === "L").length}</td></tr>; })}
          </tbody></table>{!marked.length && <p className="mt-2 text-sm text-mute">No staff attendance was taken in this month.</p>}</div>)}
        <p className="mt-2 text-xs text-mute">P present · A absent · LV leave · · not recorded. Sundays are skipped.</p>
      </Card>
    </>
  );
}
