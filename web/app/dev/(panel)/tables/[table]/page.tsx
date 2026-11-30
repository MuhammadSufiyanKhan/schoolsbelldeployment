import Link from "next/link";
import { notFound } from "next/navigation";
import { admin } from "@/lib/supabase/admin";
import { devGuard, getMeta, APPEND_ONLY } from "@/lib/dev";
import { Card, PageHeader, LinkBtn, first, type SP } from "@/components/ui";

const PAGE = 50;
const show = (v: unknown) => { const s = v === null || v === undefined ? "∅" : typeof v === "object" ? JSON.stringify(v) : String(v); return s.length > 60 ? s.slice(0, 57) + "…" : s; };

export default async function TablePage({ params, searchParams }: { params: Promise<{ table: string }>; searchParams: SP }) {
  await devGuard();
  const { table } = await params; const sp = await searchParams; const meta = await getMeta(); const cols = meta[table]; if (!cols) notFound();
  const q = (first(sp.q) ?? "").trim().slice(0, 100), page = Math.max(0, Number(first(sp.page)) || 0);
  const sortCol = cols.find((c) => c.name === first(sp.sort))?.name ?? cols.find((c) => c.pk)?.name ?? cols[0].name, desc = first(sp.dir) === "desc";
  let query = admin().from(table).select("*", { count: "exact" }).order(sortCol, { ascending: !desc }).range(page * PAGE, page * PAGE + PAGE - 1);
  const textCols = cols.filter((c) => ["text", "character varying"].includes(c.type)).map((c) => c.name);
  if (q && textCols.length) query = query.or(textCols.map((c) => `${c}.ilike.%${q.replace(/[,()%]/g, " ")}%`).join(","));
  const hasSchool = cols.some((c) => c.name === "school_id") && table !== "schools", school = first(sp.school) ?? "";
  if (hasSchool && school) query = query.eq("school_id", school);
  const { data: schoolList } = hasSchool ? await admin().from("schools").select("id,name").order("created_at") : { data: [] };
  const { data, count, error } = await query;
  const pks = cols.filter((c) => c.pk).map((c) => c.name); const ro = APPEND_ONLY.has(table);
  const link = (extra: Record<string, string>) => `/dev/tables/${table}?${new URLSearchParams({ ...(q ? { q } : {}), sort: sortCol, ...(desc ? { dir: "desc" } : {}), ...(school ? { school } : {}), page: String(page), ...extra })}`;
  const shown = cols.slice(0, 9);
  return (
    <>
      <PageHeader title={table} sub={`${count ?? 0} rows · ${cols.length} columns${pks.length ? ` · key: ${pks.join(", ")}` : " · no primary key (read only)"}${ro ? " · append-only, cannot be changed" : ""}`}>
        {!ro && <LinkBtn href={`/dev/tables/${table}/new`}>+ New row</LinkBtn>}
      </PageHeader>
      <Card>
        <form className="mb-3 flex gap-2"><input name="q" defaultValue={q} placeholder="Search text columns…" className="max-w-xs" />{hasSchool && <select name="school" defaultValue={school} className="max-w-[14rem]"><option value="">All schools</option>{(schoolList ?? []).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}<input type="hidden" name="sort" value={sortCol} /><button className="rounded-lg border border-line px-3 py-2 text-sm">Search</button></form>
        {error && <p className="mb-2 text-sm text-red-600">{error.message}</p>}
        <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr className="text-left text-mute"><th></th>{shown.map((c) => <th key={c.name} className="whitespace-nowrap px-2 py-1"><Link href={link({ sort: c.name, dir: sortCol === c.name && !desc ? "desc" : "asc", page: "0" })}>{c.name}{c.pk ? " 🔑" : ""}{sortCol === c.name ? (desc ? " ▼" : " ▲") : ""}</Link></th>)}{cols.length > shown.length && <th className="text-mute">+{cols.length - shown.length} more</th>}</tr></thead>
          <tbody>{(data ?? []).map((r, i) => { const pk = Object.fromEntries(pks.map((k) => [k, (r as Record<string, unknown>)[k]])); return (
            <tr key={i} className="border-t border-line align-top"><td className="whitespace-nowrap pr-2">{pks.length > 0 && <Link className="text-brand underline" href={`/dev/tables/${table}/row?pk=${encodeURIComponent(JSON.stringify(pk))}`}>{ro ? "view" : "edit"}</Link>}</td>
              {shown.map((c) => <td key={c.name} className="max-w-[16rem] truncate px-2 py-1 font-mono" title={String((r as Record<string, unknown>)[c.name] ?? "")}>{show((r as Record<string, unknown>)[c.name])}</td>)}{cols.length > shown.length && <td></td>}</tr>); })}</tbody></table></div>
        <div className="mt-3 flex items-center gap-3 text-sm">{page > 0 && <Link className="underline" href={link({ page: String(page - 1) })}>← Previous</Link>}<span className="text-mute">Page {page + 1}</span>{(count ?? 0) > (page + 1) * PAGE && <Link className="underline" href={link({ page: String(page + 1) })}>Next →</Link>}</div>
      </Card>
    </>
  );
}
