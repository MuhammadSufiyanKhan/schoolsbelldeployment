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
  go("msg", `${name} (${email}) is now a developer. At their first sign-in they will be asked to set up two-step sign-in with an authenticator app.`);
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
async function reset2fa(fd: FormData) {
  "use server";
  const me = await devGuard(); const db = admin(); const email = String(fd.get("email") ?? "").toLowerCase();
  const u = await findUser(email); if (!u) go("err", "No login with that email");
  const { data } = await db.auth.admin.mfa.listFactors({ userId: u!.id });
  for (const f of data?.factors ?? []) await db.auth.admin.mfa.deleteFactor({ id: f.id, userId: u!.id });
  await devLog(me.email, "reset 2-step", email, { removed: data?.factors?.length ?? 0 });
  go("msg", `Two-step sign-in reset for ${email}. At their next sign-in they must set it up again with their phone.`);
}

export default async function Developers({ searchParams }: { searchParams: SP }) {
  const me = await devGuard(); const sp = await searchParams; const db = admin();
  const [{ data: rows }, users] = await Promise.all([db.from("developers").select("email,full_name,added_by,created_at").order("created_at"), db.auth.admin.listUsers({ perPage: 200 })]);
  const byEmail = new Map(users.data.users.map((u) => [(u.email ?? "").toLowerCase(), u]));
  const list = [...devEmails().map((e) => ({ email: e, full_name: null as string | null, added_by: "hosting settings", builtin: true })), ...(rows ?? []).map((r) => ({ ...r, builtin: false }))];
  const status = await Promise.all(list.map(async (d) => { const u = byEmail.get(d.email); if (!u) return { on: false, last: null as string | null, exists: false };
    const f = await db.auth.admin.mfa.listFactors({ userId: u.id }); return { on: (f.data?.factors ?? []).some((x) => x.status === "verified"), last: u.last_sign_in_at ?? null, exists: true }; }));
  return (
    <>
      <PageHeader title="Developers & two-step sign-in" sub="Who may use this panel. Everyone needs a password AND a code from an authenticator app on their phone." />
      <Flash msg={first(sp.msg)} err={first(sp.err)} />
      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <Card><div className="overflow-x-auto"><Table head={["Developer", "Two-step", "Last sign-in", "Actions"]}>
          {list.map((d, i) => (
            <tr key={d.email} className="align-top"><td className="text-sm font-medium">{d.full_name ?? d.email}<div className="text-xs font-normal text-mute">{d.full_name ? d.email : ""} · added by {d.added_by}{d.email === me.email ? " · you" : ""}</div></td>
              <td>{!status[i].exists ? <Badge tone="warn">no login yet</Badge> : status[i].on ? <Badge>on</Badge> : <Badge tone="warn">not set up yet</Badge>}</td>
              <td className="whitespace-nowrap text-xs">{status[i].last?.slice(0, 16).replace("T", " ") ?? "never"}</td>
              <td className="space-y-1 text-xs">
                {status[i].exists && <form action={reset2fa}><input type="hidden" name="email" value={d.email} /><button className="underline" title="They set it up again with their phone at the next sign-in">Reset 2-step</button></form>}
                {!d.builtin && d.email !== me.email && <form action={removeDeveloper}><input type="hidden" name="email" value={d.email} /><button className="text-red-600 underline">Remove developer</button></form>}
                {d.builtin && <span className="text-mute">built in</span>}</td></tr>))}
        </Table></div>
          <p className="mt-3 text-xs text-mute">Lost phone? Use <b>Reset 2-step</b> on that person&apos;s row (another developer does it). They scan a new code at their next sign-in.</p></Card>
        <Card><h2 className="mb-2 font-semibold">Add a developer</h2>
          <form action={addDeveloper} className="space-y-2">
            <Field label="Their own email address"><input name="email" type="email" required placeholder="name@gmail.com" /></Field>
            <Field label="Their name"><input name="full_name" required /></Field>
            <Field label="First password (they can change it)"><input name="password" /></Field>
            <Btn>Add developer</Btn></form>
          <p className="mt-2 text-xs text-mute">Send them the address <b>/dev</b> of the developer site and their first password in a private message. At their first sign-in they set up the authenticator app.</p></Card>
      </div>
    </>
  );
}
