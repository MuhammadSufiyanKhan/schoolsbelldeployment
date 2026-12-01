import Link from "next/link";
import { redirect } from "next/navigation";
import { supabase } from "@/lib/supabase/server";
import { admin } from "@/lib/supabase/admin";
import ThemeToggle from "@/components/theme-toggle";
import { devGuard, getMeta } from "@/lib/dev";

async function signOut() { "use server"; await (await supabase()).auth.signOut(); redirect("/dev/login"); }
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const u = await devGuard(); const meta = await getMeta();
  const pending = (await admin().from("schools").select("*", { count: "exact", head: true }).eq("status", "pending")).count ?? 0;
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="w-full shrink-0 border-b border-line bg-card p-3 md:w-60 md:border-b-0 md:border-r">
        <div className="mb-3 flex items-center gap-2 font-bold text-brand"><img src="/icon-dev.svg" alt="" width={28} height={28} className="h-7 w-7 rounded-lg" />Developer</div>
        <nav className="flex flex-wrap gap-1 text-sm md:block md:space-y-1">
          {[["/dev", "Overview"], ["/dev/schools", pending ? `Schools (${pending} waiting)` : "Schools"], ["/dev/developers", "Developers & 2-step"], ["/dev/users", "Logins (auth users)"], ["/dev/sql", "SQL console"], ["/dev/audit", "Audit logs"]].map(([h, l]) => <Link key={h} href={h} className="block rounded px-2 py-1 hover:bg-line">{l}</Link>)}
          <div className="mt-3 hidden px-2 text-xs font-semibold uppercase text-mute md:block">Tables</div>
          <div className="max-h-[55vh] overflow-y-auto md:block">{Object.keys(meta).map((t) => <Link key={t} href={`/dev/tables/${t}`} className="block rounded px-2 py-0.5 font-mono text-xs hover:bg-line">{t}</Link>)}</div>
        </nav>
        <div className="mt-4 border-t border-line pt-2 text-xs text-mute"><ThemeToggle className="mb-2" />{u.email}<form action={signOut}><button className="mt-1 underline">Sign out</button></form></div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
    </div>
  );
}
