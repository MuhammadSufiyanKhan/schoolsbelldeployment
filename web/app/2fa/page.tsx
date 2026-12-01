import { redirect } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import ThemeToggle from "@/components/theme-toggle";
import { Card, Field, Btn, Flash, first, type SP } from "@/components/ui";

type Access = { status: string | null; aal: string; has_factor: boolean; required: boolean };
const tries = new Map<string, number[]>();   // brake against guessing codes, per person
async function verify(fd: FormData) {
  "use server";
  const sb = await supabase(); const { data: u } = await sb.auth.getUser(); if (!u.user) redirect("/login");
  const now = Date.now(), recent = (tries.get(u.user.id) ?? []).filter((t) => now - t < 10 * 60000);
  if (recent.length >= 8) redirect("/2fa?err=Too+many+attempts.+Wait+ten+minutes.");
  tries.set(u.user.id, [...recent, now]);
  const { data: f } = await sb.auth.mfa.listFactors(); const factor = f?.totp?.[0]; if (!factor) redirect("/2fa/setup");
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code: String(fd.get("code") ?? "").replace(/\s/g, "") });
  if (error) redirect("/2fa?err=That+code+is+not+right.+Check+the+code+in+your+app+and+try+again.");
  redirect("/");
}
async function signOut() { "use server"; await (await supabase()).auth.signOut(); redirect("/login"); }

export default async function TwoFactor({ searchParams }: { searchParams: SP }) {
  const sb = await supabase(); const { data: u } = await sb.auth.getUser(); if (!u.user) redirect("/login");
  const { data } = await sb.rpc("my_access"); const a = data as Access | null;
  if (!a || a.aal === "aal2") redirect("/");
  if (!a.has_factor) redirect(a.required ? "/2fa/setup" : "/");
  const sp = await searchParams;
  return (
    <main className="mx-auto flex min-h-screen max-w-sm items-center px-4 py-8">
      <div className="fixed right-3 top-3 z-10"><ThemeToggle variant="icon" /></div>
      <Card className="w-full space-y-4">
        <div><img src="/icon.svg" alt="Schoolsbell" width={56} height={56} className="mb-2 h-14 w-14 rounded-2xl" /><div className="text-2xl font-bold text-brand">Two-step sign-in</div>
          <p className="text-sm text-mute">Open your authenticator app and type the 6-digit code for <b>Schoolsbell</b>.</p></div>
        <Flash err={first(sp.err)} />
        <form action={verify} className="space-y-3">
          <Field label="6-digit code"><input name="code" inputMode="numeric" pattern="[0-9 ]{6,7}" autoComplete="one-time-code" maxLength={7} required autoFocus className="text-center text-xl tracking-[0.4em]" /></Field>
          <Btn className="w-full">Verify</Btn>
        </form>
        <form action={signOut} className="text-center"><button className="text-sm text-mute underline">Sign out</button></form>
        <p className="text-xs text-mute">Lost your phone? Ask your school&apos;s administrator to reset your two-step sign-in. You will scan a new code next time.</p>
      </Card>
    </main>
  );
}
