import { notFound, redirect } from "next/navigation";
import { admin } from "@/lib/supabase/admin";
import { devGuard, devLog, getMeta, APPEND_ONLY } from "@/lib/dev";
import { Card, PageHeader, LinkBtn, Btn, Flash, first, type SP } from "@/components/ui";

async function create(table: string, fd: FormData) {
  "use server";
  const u = await devGuard(); const cols = (await getMeta())[table]; if (!cols || APPEND_ONLY.has(table)) notFound();
  let body: unknown;
  try { body = JSON.parse(String(fd.get("json"))); } catch { redirect(`/dev/tables/${table}/new?err=That+is+not+valid+JSON`); }
  const rows = Array.isArray(body) ? body : [body];
  if (!rows.length || rows.length > 500 || rows.some((r) => !r || typeof r !== "object")) redirect(`/dev/tables/${table}/new?err=Give+one+object+or+a+list+of+up+to+500`);
  const bad = [...new Set(rows.flatMap((r) => Object.keys(r as object)).filter((k) => !cols.some((c) => c.name === k)))];
  if (bad.length) redirect(`/dev/tables/${table}/new?err=${encodeURIComponent("Unknown columns: " + bad.join(", "))}`);
  const { error } = await admin().from(table).insert(rows);
  await devLog(u.email, "insert", table, { count: rows.length, error: error?.message });
  redirect(error ? `/dev/tables/${table}/new?err=${encodeURIComponent(error.message)}` : `/dev/tables/${table}?msg=Created`);
}
export default async function NewRow({ params, searchParams }: { params: Promise<{ table: string }>; searchParams: SP }) {
  await devGuard();
  const { table } = await params; const sp = await searchParams; const cols = (await getMeta())[table]; if (!cols || APPEND_ONLY.has(table)) notFound();
  const template = Object.fromEntries(cols.filter((c) => !c.default || c.pk === false).map((c) => [c.name, null]));
  return (
    <>
      <PageHeader title={`${table} · new row`} sub="Columns with a default can be left out."><LinkBtn href={`/dev/tables/${table}`} ghost>Back</LinkBtn></PageHeader>
      <Flash err={first(sp.err)} />
      <Card><form action={create.bind(null, table)} className="space-y-3">
        <label className="block text-sm font-semibold">JSON: one object, or a list to add many<textarea name="json" rows={Math.min(24, cols.length + 4)} defaultValue={JSON.stringify(template, null, 2)} className="font-mono text-xs" /></label>
        <details className="text-xs text-mute"><summary>Columns</summary><ul className="mt-1 font-mono">{cols.map((c) => <li key={c.name}>{c.name}: {c.type}{c.nullable ? "" : " not null"}{c.default ? ` default ${c.default}` : ""}{c.pk ? " 🔑" : ""}</li>)}</ul></details>
        <Btn>Create</Btn></form></Card>
    </>
  );
}
