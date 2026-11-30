import { redirect } from "next/navigation";
import { headers } from "next/headers";
import Link from "next/link";
import { admin } from "@/lib/supabase/admin";
import { supabase } from "@/lib/supabase/server";
import ThemeToggle from "@/components/theme-toggle";
import { Card, Field, Btn, Flash, str, first, type SP } from "@/components/ui";

// Public school registration. New schools wait for approval unless REGISTRATION_AUTO_APPROVE=1 is set on the server.
const hits = new Map<string, number[]>(), all: number[] = [];   // small brakes against abuse (per server instance)
const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24);

async function register(fd: FormData) {
  "use server";
  const fail = (m: string): never => redirect("/register-school?err=" + encodeURIComponent(m));
  if (str(fd, "website")) redirect("/login");                                     // a hidden field only robots fill in
  const h = await headers(); const ip = (h.get("x-forwarded-for") ?? "unknown").split(",")[0].trim(), now = Date.now(), hour = 3600000;
  const mine = (hits.get(ip) ?? []).filter((t) => now - t < hour), global = all.filter((t) => now - t < hour);
  if (mine.length >= 3 || global.length >= 30) fail("Too many registrations right now. Please try again later.");
  hits.set(ip, [...mine, now]); all.splice(0, all.length, ...global, now);
  const name = str(fd, "school_name"), campus = str(fd, "campus") || "Main Campus", pName = str(fd, "full_name"), email = str(fd, "email").toLowerCase(), pw = str(fd, "password"), phone = str(fd, "phone");
  if (name.length < 3 || name.length > 80 || !pName || !email || !phone) fail("Please fill in every field.");
  if (fd.get("agree") !== "on") fail("Please confirm the box to continue.");
  if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) fail("Use a password of at least 8 characters with letters and numbers.");
  const db = admin();
  let base = slugify(str(fd, "code") || name); if (base.length < 3) base = "school-" + base.padEnd(3, "x");
  const { data: taken } = await db.from("schools").select("slug").like("slug", base + "%");
  const used = new Set((taken ?? []).map((t) => t.slug)); let slug = base, n = 2; while (used.has(slug)) slug = `${base.slice(0, 26)}-${n++}`;
  const status = process.env.REGISTRATION_AUTO_APPROVE === "1" ? "active" : "pending";
  const made = await db.rpc("dev_create_school", { p_name: name, p_slug: slug, p_campus: campus, p_status: status });
  if (made.error) fail("Could not register the school. Please check the details and try again.");
  const { school_id } = made.data as { school_id: string };
  const undo = async (uid?: string) => { if (uid) await db.auth.admin.deleteUser(uid); await db.rpc("dev_delete_school", { sch: school_id }); };
  const c = await db.auth.admin.createUser({ email, password: pw, email_confirm: true });
  if (c.error || !c.data.user) { await undo(); fail("An account with this email may already exist. Try signing in, or use a different email."); }
  const uid = c.data!.user!.id;
  const pr = await db.from("profiles").insert({ id: uid, school_id, campus_id: null, role: "super_admin", full_name: pName, must_change_password: false });
  if (pr.error) { await undo(uid); fail("Could not create the principal's account. Please try again."); }
  await db.from("schools").update({ contact: `${pName} · ${phone} · ${email}`, source: "self" }).eq("id", school_id);
  await db.from("dev_audit").insert({ actor_email: email, action: "school self-registered", target: slug, detail: { name, status } });
  await (await supabase()).auth.signInWithPassword({ email, password: pw });
  redirect(status === "active" ? "/" : "/pending");
}

export default async function RegisterSchool({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-4 py-8">
      <div className="fixed right-3 top-3 z-10"><ThemeToggle variant="icon" /></div>
      <Card className="w-full space-y-4">
        <div><img src="/icon.svg" alt="Schoolsbell" width={48} height={48} className="mb-2 h-12 w-12 rounded-xl" /><div className="text-2xl font-bold text-brand">Register your school</div><p className="text-sm text-mute">Create your school&apos;s own space: students, staff, attendance, fees, exams and parents, all separate from every other school. You become the principal.</p></div>
        <Flash err={first(sp.err)} />
        <form action={register} className="space-y-3">
          <div className="hidden" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
          <Field label="School name"><input name="school_name" required minLength={3} maxLength={80} /></Field>
          <Field label="School code (optional: short and easy to say, used by parents to sign up)"><input name="code" autoCapitalize="none" autoCorrect="off" placeholder="e.g. green-valley" /></Field>
          <Field label="First campus name"><input name="campus" placeholder="Main Campus" /></Field>
          <div className="border-t border-line pt-2 text-xs font-semibold uppercase text-mute">Principal / owner</div>
          <Field label="Your name"><input name="full_name" required /></Field>
          <Field label="Phone number (so we can reach you)"><input name="phone" type="tel" required /></Field>
          <Field label="Email (you will sign in with this)"><input name="email" type="email" required autoComplete="username" /></Field>
          <Field label="Password (8+ characters, letters and numbers)"><input name="password" type="password" required minLength={8} autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} /></Field>
          <label className="flex items-start gap-2 text-xs text-mute"><input type="checkbox" name="agree" className="mt-0.5" /> I am authorised to register this school and I will look after my students&apos; information responsibly.</label>
          <Btn className="w-full">Register school</Btn>
        </form>
        <p className="text-center text-sm text-mute">Already registered? <Link href="/login" className="text-brand underline">Sign in</Link></p>
      </Card>
    </main>
  );
}
