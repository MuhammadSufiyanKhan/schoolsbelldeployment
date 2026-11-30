import { admin } from "@/lib/supabase/admin";
import { devGuard } from "@/lib/dev";
import { Card, PageHeader, Table, first, type SP } from "@/components/ui";
import Link from "next/link";

export default async function Audit({ searchParams }: { searchParams: SP }) {
  await devGuard(); const sp = await searchParams; const db = admin();
  const which = first(sp.log) === "dev" ? "dev" : "school"; const tbl = (first(sp.table) ?? "").replace(/[^a-z_]/g, "");
  const dev = which === "dev"
    ? (await db.from("dev_audit").select("id,at,actor_email,action,target,detail").order("id", { ascending: false }).limit(200)).data ?? []
    : [];
  let q = db.from("audit_log").select("id,at,action,table_name,row_id,actor,detail").order("id", { ascending: false }).limit(200); if (tbl) q = q.eq("table_name", tbl);
  const school = which === "school" ? (await q).data ?? [] : [];
  return (
    <>
      <PageHeader title="Audit logs" sub="Both logs are append-only: nothing here can be edited or deleted." />
      <div className="mb-3 flex gap-2 text-sm"><Link href="/dev/audit" className={`rounded-full border border-line px-3 py-1 ${which === "school" ? "bg-brand text-white dark:text-black" : ""}`}>School audit log</Link><Link href="/dev/audit?log=dev" className={`rounded-full border border-line px-3 py-1 ${which === "dev" ? "bg-brand text-white dark:text-black" : ""}`}>Developer actions</Link></div>
      {which === "school" && <form className="mb-3 flex gap-2"><input name="table" defaultValue={tbl} placeholder="filter by table, e.g. students" className="max-w-xs" /><button className="rounded-lg border border-line px-3 py-2 text-sm">Filter</button></form>}
      <Card><div className="overflow-x-auto">
        {which === "dev" ? <Table head={["When", "Who", "Action", "Target", "Detail"]} empty={dev.length ? undefined : "No developer actions yet."}>{dev.map((r) => <tr key={r.id} className="align-top"><td className="whitespace-nowrap text-xs">{String(r.at).slice(0, 19).replace("T", " ")}</td><td className="text-xs">{r.actor_email}</td><td>{r.action}</td><td className="font-mono text-xs">{r.target}</td><td className="max-w-md truncate font-mono text-xs" title={JSON.stringify(r.detail)}>{JSON.stringify(r.detail)}</td></tr>)}</Table>
          : <Table head={["When", "Action", "Table", "Row", "Actor"]} empty={school.length ? undefined : "Nothing."}>{school.map((r) => <tr key={r.id}><td className="whitespace-nowrap text-xs">{String(r.at).slice(0, 19).replace("T", " ")}</td><td>{r.action}</td><td className="font-mono text-xs">{r.table_name}</td><td className="font-mono text-xs">{String(r.row_id).slice(0, 12)}</td><td className="font-mono text-xs">{r.actor ? String(r.actor).slice(0, 8) : "system"}</td></tr>)}</Table>}
      </div></Card>
    </>
  );
}
