import { redirect } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { devSignedIn, devAal, devLog } from "@/lib/dev";
import ThemeToggle from "@/components/theme-toggle";
import { Card, Field, Btn, Flash, first, type SP } from "@/components/ui";

async function confirm(fd: FormData) {
  "use server";
  const u = await devSignedIn();
  const factorId = String(fd.get("factor") ?? ""), code = String(fd.get("code") ?? "").replace(/\s/g, "");
  const { error } = await (await supabase()).auth.mfa.challengeAndVerify({ factorId, code });
  if (error) redirect("/dev/2fa/setup?err=That+code+is+not+right.+Scan+the+code+again+if+you+need+to,+and+type+the+current+6+digits.");
  await devLog(u.email, "2fa set up");
  redirect("/dev");
}
async function signOut() { "use server"; await (await supabase()).auth.signOut(); redirect("/dev/login"); }

export default async function Setup({ searchParams }: { searchParams: SP }) {
  await devSignedIn(); const a = await devAal();
  if (a.current === "aal2") redirect("/dev");
  if (a.next === "aal2") redirect("/dev/2fa");              // they already have an authenticator: just enter the code
  const sp = await searchParams; const sb = await supabase();
  // a fresh QR code each time this page opens; abandoned, never-confirmed attempts are cleaned away first
  const { data: all } = await sb.auth.mfa.listFactors();
  for (const f of all?.all ?? []) if (f.status === "unverified") await sb.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", issuer: "Schoolsbell Developer", friendlyName: "Authenticator " + new Date().toISOString().slice(0, 16) });
  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-4 py-8">
      <div className="fixed right-3 top-3 z-10"><ThemeToggle variant="icon" /></div>
      <Card className="w-full space-y-4">
        <div><img src="/icon-dev.svg" alt="" width={56} height={56} className="mb-2 h-14 w-14 rounded-2xl" /><div className="text-2xl font-bold text-brand">Set up two-step sign-in</div>
          <p className="text-sm text-mute">Developer access needs a second step. It takes a minute and protects every school's data.</p></div>
        <Flash err={first(sp.err) ?? error?.message} />
        {data && (<>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>Install an authenticator app on your phone (Google Authenticator, Microsoft Authenticator or Authy).</li>
            <li>In the app choose <b>Add account</b> and scan this code.</li>
            <li>Type the 6-digit number the app shows.</li>
          </ol>
          <div className="mx-auto w-fit rounded-xl bg-white p-3"><img src={data.totp.qr_code} alt="QR code to scan with your authenticator app" width={192} height={192} className="h-48 w-48" /></div>
          <details className="text-xs text-mute"><summary>Can&apos;t scan? Type this key into the app instead</summary><code className="mt-1 block break-all rounded bg-line p-2 text-sm text-fg">{data.totp.secret}</code></details>
          <form action={confirm} className="space-y-3"><input type="hidden" name="factor" value={data.id} />
            <Field label="6-digit code from the app"><input name="code" inputMode="numeric" pattern="[0-9 ]{6,7}" autoComplete="one-time-code" maxLength={7} required className="text-center text-xl tracking-[0.4em]" /></Field>
            <Btn className="w-full">Turn on two-step sign-in</Btn></form>
        </>)}
        <form action={signOut} className="text-center"><button className="text-sm text-mute underline">Sign out</button></form>
      </Card>
    </main>
  );
}
