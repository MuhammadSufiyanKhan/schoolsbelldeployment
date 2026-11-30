import { redirect } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { devEmails, devUser } from "@/lib/dev";
import ThemeToggle from "@/components/theme-toggle";
import { Card, Field, Btn, Flash, first, type SP } from "@/components/ui";

const tries = new Map<string, number[]>();   // very small brake against guessing, per email (per server instance)
async function login(fd: FormData) {
  "use server";
  const email = String(fd.get("email") ?? "").trim().toLowerCase(), password = String(fd.get("password") ?? "");
  const now = Date.now(), recent = (tries.get(email) ?? []).filter((t) => now - t < 10 * 60000);
  if (recent.length >= 8) redirect("/dev/login?err=Too+many+attempts.+Wait+ten+minutes.");
  tries.set(email, [...recent, now]);
  const sb = await supabase();
  const { error } = await sb.auth.signInWithPassword({ email, password });
  // The same message for a wrong password and for a login that is not a developer, so it reveals nothing.
  if (error || !devEmails().includes(email)) { await sb.auth.signOut(); redirect("/dev/login?err=Sign-in+failed"); }
  redirect("/dev");
}
export default async function DevLogin({ searchParams }: { searchParams: SP }) {
  if (await devUser()) redirect("/dev");
  const sp = await searchParams;
  return (
    <main className="mx-auto flex min-h-screen max-w-sm items-center px-4 py-8">
      <div className="fixed right-3 top-3 z-10"><ThemeToggle variant="icon" /></div>
      <Card className="w-full space-y-4">
        <div><img src="/icon-dev.svg" alt="Schoolsbell Developer" width={56} height={56} className="mb-2 h-14 w-14 rounded-2xl" /><div className="text-2xl font-bold text-brand">Schoolsbell Developer</div><p className="text-sm text-mute">Restricted. Every action is logged.</p></div>
        <Flash err={first(sp.err)} />
        <form action={login} className="space-y-3">
          <Field label="Email"><input name="email" type="email" required autoComplete="username" /></Field>
          <Field label="Password"><input name="password" type="password" required autoComplete="current-password" /></Field>
          <Btn>Sign in</Btn>
        </form>
      </Card>
    </main>
  );
}
