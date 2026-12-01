import { redirect } from "next/navigation";
import { admin } from "@/lib/supabase/admin";
import { devGuard, devLog, devEmails } from "@/lib/dev";
import { Card, PageHeader, Table, Btn, Field, Flash, first, type SP } from "@/components/ui";

const ROLES = ["super_admin", "head_office", "campus_admin", "accountant", "hr", "receptionist", "teacher", "parent", "student"];
const strong = (p: string) => p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);

async function createLogin(fd: FormData) {
  "use server";
  const u = await devGuard(); const db = admin();
  const email = String(fd.get("email")).trim().toLowerCase(), password = String(fd.get("password")), role = String(fd.get("role")), name = String(fd.get("full_name")).trim();
  if (!email || !name || !strong(password) || (role && !ROLES.includes(role))) redirect("/dev/users?err=Email,+name+and+a+password+with+8+characters+(letters+and+numbers)+are+needed");
  const c = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (c.error || !c.data.user) redirect("/dev/users?err=" + encodeURIComponent(c.error?.message ?? "Could not create"));
  let note = "Login created (no school profile: it can sign in to the developer panel only if listed in DEV_ADMIN_EMAILS)";
  if (role) {
    const schoolId = String(fd.get("school_id") ?? "");
    const { data: camp } = await db.from("campuses").select("id").eq("school_id", schoolId).order("created_at").limit(1).maybeSingle();
    if (!camp) { await db.auth.admin.deleteUser(c.data.user.id); redirect("/dev/users?err=Choose+a+school+that+has+a+campus"); }
    const { error } = await db.from("profiles").insert({ id: c.data.user.id, school_id: schoolId, campus_id: role === "super_admin" || role === "head_office" ? null : camp!.id, role, full_name: name, must_change_password: fd.get("must_change") === "on" });
    if (error) { await db.auth.admin.deleteUser(c.data.user.id); redirect("/dev/users?err=" + encodeURIComponent(error.message)); }
    note = `Login and ${role} profile created`;
  }
  await devLog(u.email, "create login", email, { role });
  redirect("/dev/users?msg=" + encodeURIComponent(note));
}
async function setPassword(fd: FormData) {
  "use server";
  const u = await devGuard(); const id = String(fd.get("id")), pw = String(fd.get("password"));
  if (!strong(pw)) redirect("/dev/users?err=Use+8+or+more+characters+with+letters+and+numbers");
  const { error } = await admin().auth.admin.updateUserById(id, { password: pw });
  await devLog(u.email, "set password", id, { error: error?.message });
  redirect(error ? "/dev/users?err=" + encodeURIComponent(error.message) : "/dev/users?msg=Password+changed");
}
async function setRole(fd: FormData) {
  "use server";
  const u = await devGuard(); const id = String(fd.get("id")), role = String(fd.get("role"));
  if (!ROLES.includes(role)) redirect("/dev/users?err=Unknown+role");
  const { error } = await admin().from("profiles").update({ role }).eq("id", id);
  await devLog(u.email, "set role", id, { role, error: error?.message });
  redirect(error ? "/dev/users?err=" + encodeURIComponent(error.message) : "/dev/users?msg=Role+changed");
}
async function reset2step(fd: FormData) {
  "use server";
  const u = await devGuard(); const id = String(fd.get("id")); const db = admin();
  const { data } = await db.auth.admin.mfa.listFactors({ userId: id });
  for (const f of data?.factors ?? []) await db.auth.admin.mfa.deleteFactor({ id: f.id, userId: id });
  const { data: who } = await db.auth.admin.getUserById(id);
  await devLog(u.email, "reset 2-step", who.user?.email ?? id, { removed: data?.factors?.length ?? 0 });
  redirect("/dev/users?msg=" + encodeURIComponent(`Two-step reset for ${who.user?.email ?? "that login"}. They set it up again at the next sign-in.`));
}
async function deleteLogin(fd: FormData) {
  "use server";
  const u = await devGuard(); const id = String(fd.get("id"));
  if (String(fd.get("confirm")).trim() !== "DELETE") redirect("/dev/users?err=Type+DELETE+to+confirm");
  if (id === u.id) redirect("/dev/users?err=You+cannot+delete+your+own+login+here");
  const db = admin(); const { data: who } = await db.auth.admin.getUserById(id);
  const { error } = await db.auth.admin.deleteUser(id);
  await devLog(u.email, "delete login", who.user?.email ?? id, { error: error?.message });
  redirect(error ? "/dev/users?err=" + encodeURIComponent(error.message) : "/dev/users?msg=Login+deleted");
}

export default async function Users({ searchParams }: { searchParams: SP }) {
  const me = await devGuard(); const sp = await searchParams; const db = admin();
  const [{ data: list }, { data: profiles }, { data: schools }, { data: devRows }] = await Promise.all([db.auth.admin.listUsers({ perPage: 200 }), db.from("profiles").select("id,role,full_name,school_id"), db.from("schools").select("id,name").order("created_at"), db.from("developers").select("email")]);
  const devSet = new Set([...devEmails(), ...(devRows ?? []).map((d) => d.email)]);
  const sn = new Map((schools ?? []).map((x) => [x.id, x.name]));
  const pm = new Map((profiles ?? []).map((p) => [p.id, p]));
  return (
    <>
      <PageHeader title="Logins" sub="Every login in the authentication system. To make someone a developer, add their email to DEV_ADMIN_EMAILS." />
      <Flash msg={first(sp.msg)} err={first(sp.err)} />
      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <Card><div className="overflow-x-auto"><Table head={["Email", "School", "Role", "Name", "Last sign-in", "Actions"]}>
          {(list?.users ?? []).map((x) => { const p = pm.get(x.id); const isDev = devSet.has((x.email ?? "").toLowerCase()); return (
            <tr key={x.id} className="align-top"><td className="text-xs">{x.email}{isDev && <span className="ml-1 rounded bg-brand px-1 text-[10px] text-white dark:text-black">dev</span>}</td>
              <td className="text-xs">{p ? sn.get(p.school_id) : "—"}</td><td><form action={setRole} className="flex gap-1"><input type="hidden" name="id" value={x.id} />{p ? <><select name="role" defaultValue={p.role} className="!py-0.5 text-xs">{ROLES.map((r) => <option key={r}>{r}</option>)}</select><button className="text-xs underline">set</button></> : <span className="text-xs text-mute">no profile</span>}</form></td>
              <td className="text-xs">{p?.full_name}</td><td className="whitespace-nowrap text-xs">{x.last_sign_in_at?.slice(0, 16).replace("T", " ") ?? "never"}</td>
              <td className="space-y-1"><form action={reset2step}><input type="hidden" name="id" value={x.id} /><button className="text-xs underline">reset 2-step</button></form><form action={setPassword} className="flex gap-1"><input type="hidden" name="id" value={x.id} /><input name="password" placeholder="new password" className="!py-0.5 text-xs" /><button className="text-xs underline">change</button></form>
                {x.id !== me.id && <form action={deleteLogin} className="flex gap-1"><input type="hidden" name="id" value={x.id} /><input name="confirm" placeholder="type DELETE" className="!py-0.5 text-xs" /><button className="text-xs text-red-600 underline">delete</button></form>}</td></tr>); })}
        </Table></div></Card>
        <Card><h2 className="mb-2 font-semibold">New login</h2><form action={createLogin} className="space-y-2">
          <Field label="Email"><input name="email" type="email" required /></Field><Field label="Full name"><input name="full_name" required /></Field>
          <Field label="Password"><input name="password" required /></Field>
          <Field label="School"><select name="school_id">{(schools ?? []).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field><Field label="School role (blank = no school profile)"><select name="role" defaultValue=""><option value="">— none —</option>{ROLES.map((r) => <option key={r}>{r}</option>)}</select></Field>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="must_change" /> Must change password at first sign-in</label><Btn>Create</Btn></form></Card>
      </div>
    </>
  );
}
