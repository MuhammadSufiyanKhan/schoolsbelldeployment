import { notFound, redirect } from "next/navigation";
import { admin } from "@/lib/supabase/admin";
import { devGuard, devLog, getMeta, APPEND_ONLY } from "@/lib/dev";
import { Card, PageHeader, LinkBtn, Btn, Flash, first, type SP } from "@/components/ui";

function parsePk(raw: string, pkCols: string[]): Record<string, unknown> | null {
  try { const o = JSON.parse(raw); return o && typeof o === "object" && pkCols.length && pkCols.every((k) => k in o) ? Object.fromEntries(pkCols.map((k) => [k, o[k]])) : null; } catch { return null; }
}
async function update(table: string, fd: FormData) {
  "use server";
  const u = await devGuard(); const meta = await getMeta(); const cols = meta[table]; if (!cols || APPEND_ONLY.has(table)) notFound();
  const pk = parsePk(String(fd.get("pk")), cols.filter((c) => c.pk).map((c) => c.name)); if (!pk) notFound();
  let body: Record<string, unknown>;
  try { body = JSON.parse(String(fd.get("json"))); } catch { redirect(`/dev/tables/${table}/row?pk=${encodeURIComponent(JSON.stringify(pk))}&err=That+is+not+valid+JSON`); }
  const bad = Object.keys(body).filter((k) => !cols.some((c) => c.name === k));
  const back = `/dev/tables/${table}/row?pk=${encodeURIComponent(JSON.stringify(pk))}`;
  if (bad.length) redirect(`${back}&err=${encodeURIComponent("Unknown columns: " + bad.join(", "))}`);
  const { error } = await admin().from(table).update(body).match(pk as Record<string, string>);
  await devLog(u.email, "update", `${table} ${JSON.stringify(pk)}`, { set: body, error: error?.message });
  redirect(error ? `${back}&err=${encodeURIComponent(error.message)}` : `${back}&msg=Saved`);
}
async function remove(table: string, fd: FormData) {
  "use server";
  const u = await devGuard(); const meta = await getMeta(); const cols = meta[table]; if (!cols || APPEND_ONLY.has(table)) notFound();
  const pk = parsePk(String(fd.get("pk")), cols.filter((c) => c.pk).map((c) => c.name)); if (!pk) notFound();
  const back = `/dev/tables/${table}/row?pk=${encodeURIComponent(JSON.stringify(pk))}`;
  if (String(fd.get("confirm")).trim() !== "DELETE") redirect(`${back}&err=Type+DELETE+to+confirm`);
  const db = admin(); const { data: before } = await db.from(table).select("*").match(pk as Record<string, string>).maybeSingle();
  const { error } = await db.from(table).delete().match(pk as Record<string, string>);
  await devLog(u.email, "delete", `${table} ${JSON.stringify(pk)}`, { row: before, error: error?.message });   // the deleted row is kept in the developer log
  redirect(error ? `${back}&err=${encodeURIComponent(error.message)}` : `/dev/tables/${table}?msg=Deleted`);
}
export default async function Row({ params, searchParams }: { params: Promise<{ table: string }>; searchParams: SP }) {
  await devGuard();
  const { table } = await params; const sp = await searchParams; const meta = await getMeta(); const cols = meta[table]; if (!cols) notFound();
  const pk = parsePk(first(sp.pk) ?? "", cols.filter((c) => c.pk).map((c) => c.name)); if (!pk) notFound();
  const { data: row } = await admin().from(table).select("*").match(pk as Record<string, string>).maybeSingle(); if (!row) notFound();
  const ro = APPEND_ONLY.has(table); const pkStr = JSON.stringify(pk);
  const editable = Object.fromEntries(Object.entries(row)); // whole row; key columns are shown but can be edited too (be careful)
  return (
    <>
      <PageHeader title={`${table} · ${ro ? "view" : "edit"} row`} sub={pkStr}><LinkBtn href={`/dev/tables/${table}`} ghost>Back to table</LinkBtn></PageHeader>
      <Flash msg={first(sp.msg)} err={first(sp.err)} />
      <Card>
        {ro ? <pre className="overflow-x-auto text-xs">{JSON.stringify(row, null, 2)}</pre> : (
          <form action={update.bind(null, table)} className="space-y-3"><input type="hidden" name="pk" value={pkStr} />
            <label className="block text-sm font-semibold">Row as JSON (change only the values you need)<textarea name="json" rows={Math.min(24, cols.length + 3)} defaultValue={JSON.stringify(editable, null, 2)} className="font-mono text-xs" /></label>
            <Btn>Save changes</Btn></form>)}
      </Card>
      {!ro && <Card className="mt-4"><h2 className="mb-2 font-semibold text-red-600">Delete this row</h2><p className="mb-2 text-xs text-mute">Permanent. Rows that depend on it may be deleted too. A copy is kept in the developer audit log.</p>
        <form action={remove.bind(null, table)} className="flex items-end gap-2"><input type="hidden" name="pk" value={pkStr} /><input name="confirm" placeholder="Type DELETE" className="max-w-[10rem]" /><Btn variant="danger">Delete</Btn></form></Card>}
    </>
  );
}
