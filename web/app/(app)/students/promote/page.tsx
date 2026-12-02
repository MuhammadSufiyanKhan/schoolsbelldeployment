import { redirect } from "next/navigation";
import { guard } from "@/lib/auth";
import { supabase } from "@/lib/supabase/server";
import PromoteList from "@/components/promote-list";
import { Card, PageHeader, LinkBtn, Flash, first, type SP } from "@/components/ui";

type Cls = { id: string; name: string; section: string; campus_id: string; monthly_fee: number };
const label = (c: { name: string; section: string }) => `${c.name}-${c.section}`;
/** "Class 1" + "A" -> "Class 2" + "A" */
const nextName = (name: string) => { const m = /^(.*?)(\d+)\s*$/.exec(name.trim()); return m ? `${m[1]}${Number(m[2]) + 1}` : null; };

async function promote(fd: FormData) {
  "use server";
  const p = await guard("students", "edit");
  const sb = await supabase();
  const from = String(fd.get("from") ?? ""), mode = String(fd.get("mode")) === "graduate" ? "graduate" : "promote";
  const ids = [...new Set(fd.getAll("s").map(String))].filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  const back = (m: string, keep = from) => redirect(`/students/promote?${keep ? `from=${keep}&` : ""}msg=${encodeURIComponent(m)}`);
  if (!ids.length) back("Tick at least one student");
  const { data: src } = await sb.from("classes").select("id,name,section,campus_id,monthly_fee").eq("id", from).maybeSingle();
  if (!src) back("Class not found");
  // only students who really are in the chosen class (row level security also limits this to the school's own)
  const { data: valid } = await sb.from("students").select("id").eq("class_id", from).eq("status", "active").in("id", ids);
  const ok = (valid ?? []).map((v) => v.id); if (!ok.length) back("None of those students are in this class any more");
  if (mode === "graduate") {
    const { error } = await sb.from("students").update({ status: "graduated" }).in("id", ok).eq("class_id", from);
    back(error ? error.message : `${ok.length} student${ok.length === 1 ? "" : "s"} marked as graduated`);
  }
  let to = String(fd.get("to") ?? ""), made = "";
  if (to === "new") {   // create the next class (same section, same campus and fee; subjects are added on the Classes page)
    const nn = nextName(src!.name); if (!nn) back("Could not work out the next class name. Create the class on the Classes page, then choose it here.");
    const { data: have } = await sb.from("classes").select("id").eq("campus_id", src!.campus_id).eq("name", nn!).eq("section", src!.section).maybeSingle();
    if (have) to = have.id;
    else {
      const { data: c, error } = await sb.from("classes").insert({ school_id: p.school_id, campus_id: src!.campus_id, name: nn!, section: src!.section, monthly_fee: src!.monthly_fee }).select("id").single();
      if (error || !c) back(error?.message ?? "Could not create the class");
      to = c!.id; made = ` The class ${nn}-${src!.section} was created (add its subjects on the Classes page).`;
    }
  }
  if (to === from) back("Choose a different class to move them to");
  const { data: dest } = await sb.from("classes").select("id,name,section,campus_id").eq("id", to).maybeSingle();
  if (!dest) back("Class not found");
  if (dest!.campus_id !== src!.campus_id) back("Students can only move to a class in the same campus");
  const { error } = await sb.from("students").update({ class_id: to }).in("id", ok).eq("class_id", from);
  if (error) back(error.message);
  await sb.from("face_templates").update({ class_id: to }).in("student_id", ok);   // keep face attendance working in the new class
  back(`${ok.length} student${ok.length === 1 ? "" : "s"} moved from ${label(src!)} to ${label(dest!)}.${made}`, to);
}

export default async function Promote({ searchParams }: { searchParams: SP }) {
  await guard("students", "edit");
  const sp = await searchParams; const sb = await supabase();
  const { data } = await sb.from("classes").select("id,name,section,campus_id,monthly_fee").order("name").order("section"); const classes = (data ?? []) as Cls[];
  const fromId = first(sp.from) ?? "";
  const from = classes.find((c) => c.id === fromId);
  const { data: studs } = from ? await sb.from("students").select("id,full_name,admission_no,roll_no").eq("class_id", from.id).eq("status", "active").order("roll_no").order("full_name") : { data: [] };
  const list = (studs ?? []).map((s) => ({ id: s.id, name: s.full_name, adm: s.admission_no ?? "", roll: String(s.roll_no ?? "") }));
  const targets = from ? classes.filter((c) => c.id !== from.id && c.campus_id === from.campus_id).map((c) => ({ id: c.id, label: label(c) })) : [];
  const nn = from ? nextName(from.name) : null;
  const next = from && nn ? classes.find((c) => c.name.trim() === nn && c.section === from.section && c.campus_id === from.campus_id) : undefined;
  const suggested = next?.id ?? (nn ? "new" : targets[0]?.id ?? "");
  return (
    <>
      <PageHeader title="Move students up" sub="Pick a class, tick who moves, choose the next class. Anyone you leave unticked stays where they are."><LinkBtn href="/students" ghost>Back to students</LinkBtn></PageHeader>
      <Flash msg={first(sp.msg)} />
      <Card className="mb-4"><form className="flex flex-wrap items-end gap-2"><label className="text-sm">Class to move up
        <select name="from" defaultValue={fromId}><option value="">— choose a class —</option>{classes.map((c) => <option key={c.id} value={c.id}>{label(c)}</option>)}</select></label>
        <button className="rounded-lg border border-line px-4 py-2 text-sm">Show students</button></form></Card>
      {from && (list.length ? <Card><h2 className="mb-3 font-semibold">{label(from)} · {list.length} students</h2>
        <PromoteList key={from.id} students={list} action={promote} targets={targets} suggested={suggested} fromLabel={label(from)} fromId={from.id} />
      </Card> : <Card><p className="text-sm text-mute">{label(from)} has no active students.</p></Card>)}
      <p className="mt-3 text-xs text-mute">Past attendance, marks and fee records stay with each student and keep showing the class they were in at the time. Moved the wrong students? Pick their new class here and move them back.</p>
    </>
  );
}
