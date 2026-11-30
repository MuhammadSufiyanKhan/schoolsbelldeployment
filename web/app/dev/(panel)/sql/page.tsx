import { devGuard, devLog, devSql } from "@/lib/dev";
import SqlConsole from "@/components/sql-console";
import { Card, PageHeader } from "@/components/ui";

type Res = { rows?: Record<string, unknown>[]; rows_affected?: number; error?: string; ms?: number } | null;
async function run(_prev: Res, fd: FormData): Promise<Res> {
  "use server";
  const u = await devGuard(); const sql = String(fd.get("sql") ?? "").trim().slice(0, 20000); if (!sql) return { error: "Type a query." };
  const write = fd.get("write") === "on";
  if (write && String(fd.get("confirm")).trim() !== "RUN") return { error: 'To allow changes, tick the box and type RUN in the field.' };
  const t0 = Date.now(); const r = await devSql(sql, write); const ms = Date.now() - t0;
  await devLog(u.email, write ? "sql (write)" : "sql (read)", undefined, { sql: sql.slice(0, 4000), error: r.error, rows_affected: r.rows_affected });
  return { ...r, ms };
}
export default async function Sql() {
  await devGuard();
  return (
    <>
      <PageHeader title="SQL console" sub="Direct access to the database. Reads are safe by default; changes need the box ticked and RUN typed. Everything is logged." />
      <Card><SqlConsole run={run} /></Card>
      <p className="mt-3 text-xs text-mute">Reads run inside a read-only transaction with a 20 second limit. A change statement runs for real and cannot be undone here. The school audit log is protected by the database and cannot be edited, whatever you run.</p>
    </>
  );
}
