import { redirect } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import ThemeToggle from "@/components/theme-toggle";
import { Card } from "@/components/ui";

async function signOut() { "use server"; await (await supabase()).auth.signOut(); redirect("/login"); }
export default async function Pending() {
  const p = await getProfile();
  if (!p) redirect("/login");
  if (p.school_active) redirect("/");
  const { data: acc } = await (await supabase()).rpc("my_access");
  const a = acc as { status: string | null; aal: string; has_factor: boolean; required: boolean } | null;
  const status = a?.status;
  if (status === "active") {   // blocked only by two-step: send them to the right step
    if (a?.has_factor && a.aal !== "aal2") redirect("/2fa");
    if (a?.required && !a.has_factor) redirect("/2fa/setup");
    redirect("/");
  }
  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-4 py-8">
      <div className="fixed right-3 top-3 z-10"><ThemeToggle variant="icon" /></div>
      <Card className="w-full space-y-4 text-center">
        <img src="/icon.svg" alt="Schoolsbell" width={56} height={56} className="mx-auto h-14 w-14 rounded-2xl" /><div className="text-2xl font-bold text-brand">Schoolsbell</div>
        {status === "suspended" ? (<><h1 className="text-lg font-semibold">Access suspended</h1><p className="text-sm text-mute">This school&apos;s access has been paused. Please contact Schoolsbell support.</p></>)
          : (<><h1 className="text-lg font-semibold">Your school is waiting for approval</h1><p className="text-sm text-mute">Thank you for registering, {p.full_name}. We check every new school before it goes live. You can sign in again later; once it is approved you will land straight in your school.</p></>)}
        <form action={signOut}><button className="rounded-lg border border-line px-4 py-2 text-sm">Sign out</button></form>
      </Card>
    </main>
  );
}
