import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { supabase } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import { createClient } from "@supabase/supabase-js";
import ConfirmButton from "@/components/confirm-button";
import { Card, Field, Btn, Flash, PageHeader, LinkBtn, Badge, str, first, type SP } from "@/components/ui";

async function change(fd: FormData) {
  "use server";
  const p = await requireProfile();
  const sb = await supabase();
  const next = str(fd, "next");
  if (next.length < 8 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) redirect("/account?err=Use+at+least+8+characters+with+letters+and+numbers");
  // checked with a throw-away client: signing in again on the real one would replace a two-step session with a password-only one
  const check = await createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } }).auth.signInWithPassword({ email: p.email, password: str(fd, "current") });
  if (check.error) redirect("/account?err=Current+password+is+wrong");
  const { error } = await sb.auth.updateUser({ password: next });
  if (error) redirect("/account?err=" + encodeURIComponent(error.message));
  await admin().from("profiles").update({ must_change_password: false }).eq("id", p.id); // users cannot edit their own profile row (it holds the role)
  redirect("/account?msg=Password+updated");
}

async function turnOff(fd: FormData) {
  "use server";
  await requireProfile(); const sb = await supabase();
  const { data: acc } = await sb.rpc("my_access");
  if ((acc as { required: boolean } | null)?.required) redirect("/account?err=Your+school+requires+two-step+sign-in+for+your+role.");
  const { data: f } = await sb.auth.mfa.listFactors();
  for (const x of f?.all ?? []) { const { error } = await sb.auth.mfa.unenroll({ factorId: x.id }); if (error) redirect("/account?err=" + encodeURIComponent(error.message)); }
  redirect("/account?msg=Two-step+sign-in+is+off");
}

export default async function Account({ searchParams }: { searchParams: SP }) {
  const p = await requireProfile();
  const sp = await searchParams;
  const sb = await supabase();
  const { data: acc } = await sb.rpc("my_access"); const a = acc as { has_factor: boolean; required: boolean } | null;
  return (
    <>
      <PageHeader title="Account" sub={`${p.full_name} · ${p.email}`} />
      <Flash msg={first(sp.msg)} err={first(sp.err) ?? (p.must_change_password ? "Please change your temporary password." : undefined)} />
      <Card className="max-w-md"><h2 className="mb-3 font-semibold">Change password</h2>
        <form action={change} className="space-y-3"><Field label="Current password"><input type="password" name="current" required /></Field>
          <Field label="New password (8+ characters, letters and numbers)"><input type="password" name="next" required minLength={8} /></Field><Btn>Update</Btn></form></Card>
      <Card className="mt-4 max-w-md"><div className="mb-2 flex items-center gap-2"><h2 className="font-semibold">Two-step sign-in</h2>{a?.has_factor ? <Badge>on</Badge> : <Badge tone="mute">off</Badge>}{a?.required && <Badge tone="warn">required for your role</Badge>}</div>
        <p className="mb-3 text-sm text-mute">After your password you also type a 6-digit code from an authenticator app on your phone. Even if someone learns your password, they cannot sign in.</p>
        {a?.has_factor ? (a.required ? <p className="text-sm text-mute">Your school requires this for your role. If you change phone, ask your school&apos;s administrator to reset it.</p>
          : <form action={turnOff}><ConfirmButton message="Turn off two-step sign-in?" className="rounded-lg border border-line px-4 py-2 text-sm">Turn off</ConfirmButton></form>)
          : <LinkBtn href="/2fa/setup?next=/account">Turn on two-step sign-in</LinkBtn>}</Card>
    </>
  );
}
