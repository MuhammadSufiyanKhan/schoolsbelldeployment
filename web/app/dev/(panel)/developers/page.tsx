import { redirect } from "next/navigation";
import { admin } from "@/lib/supabase/admin";
import { devGuard, devLog, devEmails } from "@/lib/dev";
import { Card, PageHeader, Table, Btn, Field, Flash, Badge, first, type SP } from "@/components/ui";

const strong = (p: string) => p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);
const go = (k: "msg" | "err", m: string): never => redirect(`/dev/developers?${k}=${encodeURIComponent(m)}`);
const findUser = async (email: string) => (await admin().auth.admin.listUsers({ perPage: 200 })).data.users.find((u) => (u.email ?? "").toLowerCase() === email);

async function addDeveloper(fd: FormData) {
  "use server";
  const me = await devGuard(); const db = admin();
  const email = String(fd.get("email") ?? "").trim().toLowerCase(), name = String(fd.get("full_name") ?? "").trim(), pw = String(fd.get("password") ?? "");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name) go("err", "Give their own email address and their name");
  if (devEmails().includes(email) || (await db.from("developers").select("email").eq("email", email).maybeSingle()).data) go("err", "That person is already a developer");
  let user = await findUser(email);
  if (user) {
    if ((await db.from("profiles").select("id").eq("id", user.id).maybeSingle()).data) go("err", "That email belongs to a school login (a principal, teacher or parent). Developers need their own separate login: use a different email.");
  } else {
    if (!strong(pw)) go("err", "Give them a first password: 8 or more characters with letters and numbers (they can change it later)");
    const c = await db.auth.admin.createUser({ email, password: pw, email_confirm: true });
    if (c.error || !c.data.user) go("err", c.error?.message ?? "Could not create the login");
    user = c.data!.user!;
  }
  const { error } = await db.from("developers").insert({ email, full_name: name, added_by: me.email });
  if (error) go("err", error.message);
  await devLog(me.email, "add developer", email, { name });
  go("msg", `${name} (${email}) is now a developer.`);
}
async function removeDeveloper(fd: FormData) {
  "use server";
  const me = await devGuard(); const db = admin(); const email = String(fd.get("email") ?? "").toLowerCase();
  if (email === me.email) go("err", "You cannot remove yourself");
  if (devEmails().includes(email)) go("err", "That developer is set in the hosting settings (DEV_ADMIN_EMAILS), so it can only be changed there");
  const { error } = await db.from("developers").delete().eq("email", email);
  if (error) go("err", error.message);
  const u = await findUser(email);
  if (u && !(await db.from("profiles").select("id").eq("id", u.id).maybeSingle()).data) await db.auth.admin.deleteUser(u.id);   // their login goes too (it has no school role)
  await devLog(me.email, "remove developer", email);
  go("msg", `${email} can no longer use the developer panel`);
}
export default async function Developers({ searchParams }: { searchParams: SP }) {
  const me = await devGuard(); const sp = await searchParams; const db = admin();
  const [{ data: rows }, users] = await Promise.all([db.from("developers").select("email,full_name,added_by,created_at").order("created_at"), db.auth.admin.listUsers({ perPage: 200 })]);
  const byEmail = new Map(users.data.users.map((u) => [(u.email ?? "").toLowerCase(), u]));
  const list = [...devEmails().map((e) => ({ email: e, full_name: null as string | null, added_by: "hosting settings", builtin: true })), ...(rows ?? []).map((r) => ({ ...r, builtin: false }))];
  const status = list.map((d) => { const u = byEmail.get(d.email); return { last: u?.last_sign_in_at ?? null, exists: !!u }; });
  return (
    <>
      <PageHeader title="Developers" sub="Who may use this panel. Developers sign in with their own email and password." />
      <Flash msg={first(sp.msg)} err={first(sp.err)} />
      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <Card><div className="overflow-x-auto"><Table head={["Developer", "Login", "Last sign-in", "Actions"]}>
          {list.map((d, i) => (
            <tr key={d.email} className="align-top"><td className="text-sm font-medium">{d.full_name ?? d.email}<div className="text-xs font-normal text-mute">{d.full_name ? d.email : ""} · added by {d.added_by}{d.email === me.email ? " · you" : ""}</div></td>
              <td>{status[i].exists ? <Badge>ready</Badge> : <Badge tone="warn">no login yet</Badge>}</td>
              <td className="whitespace-nowrap text-xs">{status[i].last?.slice(0, 16).replace("T", " ") ?? "never"}</td>
              <td className="space-y-1 text-xs">
                {!d.builtin && d.email !== me.email && <form action={removeDeveloper}><input type="hidden" name="email" value={d.email} /><button className="text-red-600 underline">Remove developer</button></form>}
                {d.builtin && <span className="text-mute">built in</span>}</td></tr>))}
        </Table></div></Card>
        <Card><h2 className="mb-2 font-semibold">Add a developer</h2>
          <form action={addDeveloper} className="space-y-2">
            <Field label="Their own email address"><input name="email" type="email" required placeholder="name@gmail.com" /></Field>
            <Field label="Their name"><input name="full_name" required /></Field>
            <Field label="First password (they can change it)"><input name="password" /></Field>
            <Btn>Add developer</Btn></form>
          <p className="mt-2 text-xs text-mute">Send them the address <b>/dev</b> of the developer site and their first password in a private message.</p></Card>
      </div>
    </>
  );
}
