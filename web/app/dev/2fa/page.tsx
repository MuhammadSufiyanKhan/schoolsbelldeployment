import { redirect } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { devSignedIn, devAal, devLog } from "@/lib/dev";
import ThemeToggle from "@/components/theme-toggle";
import { Card, Field, Btn, Flash, first, type SP } from "@/components/ui";

const tries = new Map<string, number[]>();   // brake against guessing codes, per developer
async function verify(fd: FormData) {
  "use server";
  const u = await devSignedIn();
  const now = Date.now(), recent = (tries.get(u.id) ?? []).filter((t) => now - t < 10 * 60000);
  if (recent.length >= 8) redirect("/dev/2fa?err=Too+many+attempts.+Wait+ten+minutes.");
  tries.set(u.id, [...recent, now]);
  const code = String(fd.get("code") ?? "").replace(/\s/g, "");
  const sb = await supabase(); const { data: f } = await sb.auth.mfa.listFactors();
  const factor = f?.totp?.[0];
  if (!factor) redirect("/dev/2fa/setup");
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (error) { await devLog(u.email, "2fa failed"); redirect("/dev/2fa?err=That+code+is+not+right.+Check+the+code+in+your+app+and+try+again."); }
  redirect("/dev");
}
async function signOut() { "use server"; await (await supabase()).auth.signOut(); redirect("/dev/login"); }

export default async function TwoFactor({ searchParams }: { searchParams: SP }) {
  await devSignedIn(); const a = await devAal();
  if (a.current === "aal2") redirect("/dev");
  if (a.next !== "aal2") redirect("/dev/2fa/setup");
  const sp = await searchParams;
  return (
    <main className="mx-auto flex min-h-screen max-w-sm items-center px-4 py-8">
      <div className="fixed right-3 top-3 z-10"><ThemeToggle variant="icon" /></div>
      <Card className="w-full space-y-4">
        <div><img src="/icon-dev.svg" alt="" width={56} height={56} className="mb-2 h-14 w-14 rounded-2xl" /><div className="text-2xl font-bold text-brand">Two-step sign-in</div>
          <p className="text-sm text-mute">Open your authenticator app and type the 6-digit code for <b>Schoolsbell Developer</b>.</p></div>
        <Flash err={first(sp.err)} />
        <form action={verify} className="space-y-3">
          <Field label="6-digit code"><input name="code" inputMode="numeric" pattern="[0-9 ]{6,7}" autoComplete="one-time-code" maxLength={7} required autoFocus className="text-center text-xl tracking-[0.4em]" /></Field>
          <Btn className="w-full">Verify</Btn>
        </form>
        <form action={signOut} className="text-center"><button className="text-sm text-mute underline">Sign out</button></form>
        <p className="text-xs text-mute">Lost your phone? Ask another developer to reset your two-step sign-in (Developers → Reset 2-step).</p>
      </Card>
    </main>
  );
}
