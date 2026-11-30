"use client";
import { useActionState, useState } from "react";

type Res = { rows?: Record<string, unknown>[]; rows_affected?: number; error?: string; ms?: number } | null;
export default function SqlConsole({ run }: { run: (prev: Res, fd: FormData) => Promise<Res> }) {
  const [res, act, pending] = useActionState(run, null);
  const [sql, setSql] = useState(""); const [write, setWrite] = useState(false); const [confirm, setConfirm] = useState("");   // controlled, so a run never wipes the query
  const cols = res?.rows?.[0] ? Object.keys(res.rows[0]) : [];
  return (
    <div className="space-y-3">
      <form action={act} className="space-y-2">
        <textarea name="sql" rows={8} required spellCheck={false} value={sql} onChange={(e) => setSql(e.target.value)} className="font-mono text-xs" placeholder="select * from public.students limit 20;" />
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-1"><input type="checkbox" name="write" checked={write} onChange={(e) => setWrite(e.target.checked)} /> Allow changes (INSERT / UPDATE / DELETE / DDL)</label>
          <input name="confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder='type RUN to allow changes' className="max-w-[14rem]" />
          <button disabled={pending} className="rounded-lg bg-brand px-4 py-2 font-semibold text-white disabled:opacity-60 dark:text-black">{pending ? "Running…" : "Run"}</button>
        </div>
      </form>
      {res?.error && <pre className="whitespace-pre-wrap rounded border border-red-500 p-3 text-xs text-red-600">{res.error}</pre>}
      {res?.rows_affected !== undefined && <p className="text-sm">Done. Rows affected: <b>{res.rows_affected}</b>{res.ms ? ` · ${res.ms} ms` : ""}</p>}
      {res?.rows && <div className="overflow-x-auto"><p className="mb-1 text-xs text-mute">{res.rows.length} rows{res.ms ? ` · ${res.ms} ms` : ""} (first 500 shown)</p>
        <table className="w-full text-xs"><thead><tr className="text-left text-mute">{cols.map((c) => <th key={c} className="px-2 py-1">{c}</th>)}</tr></thead><tbody>
          {res.rows.slice(0, 500).map((r, i) => <tr key={i} className="border-t border-line">{cols.map((c) => <td key={c} className="max-w-[18rem] truncate px-2 py-1 font-mono" title={String(r[c] ?? "")}>{r[c] === null ? "∅" : typeof r[c] === "object" ? JSON.stringify(r[c]) : String(r[c])}</td>)}</tr>)}</tbody></table></div>}
    </div>
  );
}
