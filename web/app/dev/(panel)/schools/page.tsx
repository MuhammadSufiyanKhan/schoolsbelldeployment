import { redirect } from "next/navigation";
import { admin } from "@/lib/supabase/admin";
import { devGuard, devLog } from "@/lib/dev";
import { Card, PageHeader, Table, Btn, Field, Flash, first, type SP } from "@/components/ui";

const strong = (p: string) => p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);
const back = (q: string) => redirect("/dev/schools?" + q);
const msg = (m: string) => back("msg=" + encodeURIComponent(m)), err = (m: string) => back("err=" + encodeURIComponent(m));

async function createSchool(fd: FormData) {
  "use server";
  const u = await devGuard(); const db = admin();
  const name = String(fd.get("name") ?? "").trim(), slug = String(fd.get("slug") ?? "").trim().toLowerCase(), campus = String(fd.get("campus") ?? "").trim() || "Main Campus";
  const pName = String(fd.get("p_name") ?? "").trim(), pEmail = String(fd.get("p_email") ?? "").trim().toLowerCase(), pPass = String(fd.get("p_password") ?? "");
  if (!name || !pName || !pEmail) err("Give the school name, and the principal's name and email");
  if (!strong(pPass)) err("The principal's password needs 8 or more characters with letters and numbers");
  const made = await db.rpc("dev_create_school", { p_name: name, p_slug: slug, p_campus: campus });
  if (made.error) err(made.error.message.replace(/^.*?: /, ""));
  const { school_id, campus_id } = made.data as { school_id: string; campus_id: string };
  const undo = async (uid?: string) => { if (uid) await db.auth.admin.deleteUser(uid); await db.rpc("dev_delete_school", { sch: school_id }); };
  const c = await db.auth.admin.createUser({ email: pEmail, password: pPass, email_confirm: true });
  if (c.error || !c.data.user) { await undo(); err("Could not create the principal's login: " + (c.error?.message ?? "unknown")); }
  const uid = c.data!.user!.id;
  const pr = await db.from("profiles").insert({ id: uid, school_id, campus_id: null, role: "super_admin", full_name: pName, must_change_password: fd.get("must_change") === "on" });
  if (pr.error) { await undo(uid); err(pr.error.message); }
  if (fd.get("demo") === "on") { const s = await db.rpc("dev_seed_demo", { sch: school_id, camp: campus_id }); if (s.error) { await devLog(u.email, "create school (sample data failed)", slug, { error: s.error.message }); redirect("/dev/schools?err=" + encodeURIComponent("School created, but the sample data failed: " + s.error.message)); } }
  await devLog(u.email, "create school", slug, { name, principal: pEmail, sample_data: fd.get("demo") === "on" });
  msg(`School "${name}" created. The principal can sign in at the normal address with ${pEmail}.`);
}
async function addCampus(fd: FormData) {
  "use server";
  const u = await devGuard(); const sid = String(fd.get("school_id")), name = String(fd.get("name") ?? "").trim();
  if (!name) err("Give the campus a name");
  const { error } = await admin().from("campuses").insert({ school_id: sid, name });
  await devLog(u.email, "add campus", sid, { name, error: error?.message });
  error ? err(error.message) : msg("Campus added");
}
async function loadDemo(fd: FormData) {
  "use server";
  const u = await devGuard(); const sid = String(fd.get("school_id")); const db = admin();
  const { data: camp } = await db.from("campuses").select("id").eq("school_id", sid).order("created_at").limit(1).maybeSingle();
  if (!camp) err("This school has no campus");
  const s = await db.rpc("dev_seed_demo", { sch: sid, camp: camp!.id });
  await devLog(u.email, "load sample data", sid, { error: s.error?.message });
  s.error ? err(s.error.message) : msg("Sample data added (admission numbers start with DEMO-)");
}
async function setStatus(fd: FormData) {
  "use server";
  const u = await devGuard(); const sid = String(fd.get("school_id")), status = String(fd.get("status"));
  if (!["active", "pending", "suspended"].includes(status)) err("Unknown status");
  const db = admin(); const { data: sch } = await db.from("schools").select("name,slug").eq("id", sid).maybeSingle();
  const { error } = await db.from("schools").update({ status }).eq("id", sid);
  await devLog(u.email, `school ${status}`, sch?.slug ?? sid, { error: error?.message });
  error ? err(error.message) : msg(`${sch?.name} is now ${status}.${status === "suspended" ? " Its people can no longer read or change anything." : ""}`);
}
async function setPolicy(fd: FormData) {
  "use server";
  const u = await devGuard(); const sid = String(fd.get("school_id")), policy = String(fd.get("policy"));
  if (!["off", "office", "staff"].includes(policy)) err("Unknown policy");
  const { error } = await admin().from("schools").update({ mfa_policy: policy }).eq("id", sid);
  await devLog(u.email, "two-step policy", sid, { policy, error: error?.message });
  error ? err(error.message) : msg("Two-step sign-in policy saved");
}
async function deleteSchool(fd: FormData) {
  "use server";
  const u = await devGuard(); const sid = String(fd.get("school_id")); const db = admin();
  const { data: sch } = await db.from("schools").select("name,slug").eq("id", sid).maybeSingle();
  if (!sch) err("School not found");
  if (String(fd.get("confirm")).trim() !== sch!.slug) err(`Type the school code (${sch!.slug}) to confirm`);
  const { count } = await db.from("schools").select("*", { count: "exact", head: true });
  if ((count ?? 0) <= 1) err("This is the only school. It cannot be deleted from here.");
  const { data: people } = await db.from("profiles").select("id").eq("school_id", sid);
  const r = await db.rpc("dev_delete_school", { sch: sid });
  if (r.error) { await devLog(u.email, "delete school (failed)", sch!.slug, { error: r.error.message }); err(r.error.message); }
  for (const p of people ?? []) await db.auth.admin.deleteUser(p.id);   // their logins go with the school
  await devLog(u.email, "delete school", sch!.slug, { name: sch!.name, logins_removed: people?.length ?? 0 });
  msg(`School "${sch!.name}" and its ${people?.length ?? 0} logins were deleted.`);
}

export default async function Schools({ searchParams }: { searchParams: SP }) {
  await devGuard(); const sp = await searchParams; const db = admin();
  const { data: schools } = await db.from("schools").select("id,name,slug,created_at,status,contact,source,mfa_policy").order("created_at");
  const rows = await Promise.all((schools ?? []).map(async (s) => {
    const n = async (t: string) => (await db.from(t).select("*", { count: "exact", head: true }).eq("school_id", s.id)).count ?? 0;
    const [campuses, students, staff, logins] = await Promise.all([n("campuses"), n("students"), n("staff"), n("profiles")]);
    return { ...s, campuses, students, staff, logins };
  }));
  return (
    <>
      <PageHeader title="Schools" sub="Every school is a separate tenant: its own students, staff, fees, logins and settings. No school can see another's data." />
      <Flash msg={first(sp.msg)} err={first(sp.err)} />
      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <Card><div className="overflow-x-auto"><Table head={["School", "Status", "Two-step", "Code", "Campuses", "Students", "Staff", "Logins", "Actions"]}>
          {rows.map((s) => (
            <tr key={s.id} className="align-top"><td className="font-medium">{s.name}<div className="text-[10px] text-mute">{s.created_at.slice(0, 10)}{s.source === "self" ? " · self-registered" : ""}</div>{s.contact && <div className="max-w-[16rem] text-[10px] text-mute">{s.contact}</div>}</td><td><span className={`rounded px-1.5 py-0.5 text-xs ${s.status === "active" ? "bg-teal-600/20" : s.status === "pending" ? "bg-amber-500/30 font-semibold" : "bg-red-600/25"}`}>{s.status}</span></td><td><form action={setPolicy} className="flex gap-1"><input type="hidden" name="school_id" value={s.id} /><select name="policy" defaultValue={s.mfa_policy} className="!py-0.5 text-xs"><option value="off">Optional</option><option value="office">Required: office roles</option><option value="staff">Required: all staff</option></select><button className="text-xs underline">save</button></form></td><td className="font-mono text-xs">{s.slug}</td><td>{s.campuses}</td><td>{s.students}</td><td>{s.staff}</td><td>{s.logins}</td>
              <td className="space-y-1 text-xs">
                <form action={setStatus} className="flex gap-2"><input type="hidden" name="school_id" value={s.id} />{s.status !== "active" && <button name="status" value="active" className="font-semibold text-teal-700 underline dark:text-teal-300">{s.status === "pending" ? "Approve" : "Reactivate"}</button>}{s.status === "active" && <button name="status" value="suspended" className="text-red-600 underline">Suspend</button>}</form>
                <form action={addCampus} className="flex gap-1"><input type="hidden" name="school_id" value={s.id} /><input name="name" placeholder="new campus name" className="!py-0.5 text-xs" /><button className="underline">add</button></form>
                {s.students === 0 && <form action={loadDemo}><input type="hidden" name="school_id" value={s.id} /><button className="underline">load sample data</button></form>}
                {rows.length > 1 && <form action={deleteSchool} className="flex gap-1"><input type="hidden" name="school_id" value={s.id} /><input name="confirm" placeholder={`type ${s.slug}`} className="!py-0.5 text-xs" /><button className="text-red-600 underline">delete school</button></form>}</td></tr>))}
        </Table></div>
          <p className="mt-2 text-xs text-mute">The school code is also what parents of that school enter when they sign up.</p></Card>
        <Card><h2 className="mb-2 font-semibold">Add a school</h2>
          <form action={createSchool} className="space-y-2">
            <Field label="School name"><input name="name" required /></Field>
            <Field label="School code (3-30 letters, digits, hyphens)"><input name="slug" required pattern="[a-z0-9\-]{3,30}" placeholder="green-valley" /></Field>
            <Field label="First campus"><input name="campus" placeholder="Main Campus" /></Field>
            <div className="border-t border-line pt-2 text-xs font-semibold uppercase text-mute">Principal login</div>
            <Field label="Principal's name"><input name="p_name" required /></Field><Field label="Email"><input name="p_email" type="email" required /></Field><Field label="Password"><input name="p_password" required /></Field>
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="must_change" defaultChecked /> Must change password at first sign-in</label>
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="demo" /> Fill with sample data (for a demo)</label>
            <Btn>Create school</Btn></form></Card>
      </div>
    </>
  );
}
