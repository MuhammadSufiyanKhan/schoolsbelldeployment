import Link from "next/link";
import { admin } from "@/lib/supabase/admin";
import { getMeta } from "@/lib/dev";
import { Card, PageHeader, Table } from "@/components/ui";

export default async function DevHome() {
  const meta = await getMeta(); const db = admin();
  const names = Object.keys(meta);
  const counts = await Promise.all(names.map(async (t) => [t, (await db.from(t).select("*", { count: "exact", head: true })).count ?? 0] as const));
  const [{ data: recent }, users] = await Promise.all([db.from("dev_audit").select("at,actor_email,action,target").order("id", { ascending: false }).limit(12), db.auth.admin.listUsers({ perPage: 1 })]);
  return (
    <>
      <PageHeader title="Overview" sub="Full access to every table, login and query. Changes made here are live and logged." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><h2 className="mb-2 font-semibold">Tables ({names.length})</h2><div className="max-h-96 overflow-y-auto"><Table head={["Table", "Rows"]}>{counts.map(([t, n]) => <tr key={t}><td><Link className="font-mono text-brand hover:underline" href={`/dev/tables/${t}`}>{t}</Link></td><td>{n}</td></tr>)}</Table></div>
          <p className="mt-2 text-xs text-mute">Logins in the auth system: {(users.data as unknown as { total?: number })?.total ?? "?"}</p></Card>
        <Card><h2 className="mb-2 font-semibold">Recent developer actions</h2><Table head={["When", "Who", "Action", "Target"]} empty={recent?.length ? undefined : "Nothing yet."}>{(recent ?? []).map((r, i) => <tr key={i}><td className="whitespace-nowrap text-xs">{String(r.at).slice(0, 19).replace("T", " ")}</td><td className="text-xs">{r.actor_email}</td><td>{r.action}</td><td className="font-mono text-xs">{r.target}</td></tr>)}</Table></Card>
      </div>
    </>
  );
}
