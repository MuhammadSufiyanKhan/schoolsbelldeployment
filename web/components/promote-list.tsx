"use client";
import { useState } from "react";

type Stu = { id: string; name: string; adm: string; roll: string };
/** The class list with a tick box per student (everyone ticked: untick the ones who stay back). */
export default function PromoteList({ students, action, targets, suggested, fromLabel, fromId }: {
  students: Stu[]; action: (fd: FormData) => Promise<void>; targets: { id: string; label: string }[]; suggested: string; fromLabel: string; fromId: string;
}) {
  const [on, setOn] = useState<Set<string>>(new Set(students.map((s) => s.id)));
  const [target, setTarget] = useState(suggested); const [mode, setMode] = useState<"promote" | "graduate">("promote");
  const toggle = (id: string) => setOn((x) => { const n = new Set(x); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const label = target === "new" ? "a new class (created for you)" : targets.find((t) => t.id === target)?.label ?? "…";
  const ready = on.size > 0 && (mode === "graduate" || !!target);
  return (
    <form action={action} onSubmit={(e) => { const m = mode === "graduate" ? `Mark ${on.size} student${on.size === 1 ? "" : "s"} as graduated and remove them from ${fromLabel}?` : `Move ${on.size} student${on.size === 1 ? "" : "s"} from ${fromLabel} to ${label}? The ${students.length - on.size} unticked stay in ${fromLabel}.`; if (!window.confirm(m)) e.preventDefault(); }} className="space-y-4"><input type="hidden" name="from" value={fromId} />
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">What to do
          <select name="mode" value={mode} onChange={(e) => setMode(e.target.value as "promote" | "graduate")}><option value="promote">Move up to the next class</option><option value="graduate">Mark as graduated (leaving school)</option></select></label>
        {mode === "promote" && <label className="text-sm">Move them to
          <select name="to" value={target} onChange={(e) => setTarget(e.target.value)}>{suggested === "new" && <option value="new">➕ Create the next class for me</option>}{targets.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}{suggested !== "new" && <option value="new">➕ Create a new class…</option>}</select></label>}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm"><button type="button" className="rounded-lg border border-line px-3 py-1" onClick={() => setOn(new Set(students.map((s) => s.id)))}>Tick all</button>
        <button type="button" className="rounded-lg border border-line px-3 py-1" onClick={() => setOn(new Set())}>Untick all</button><span className="text-mute"><b className="text-fg">{on.size}</b> of {students.length} ticked</span></div>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-line text-left text-xs uppercase text-mute"><th className="w-10 px-2 py-2"></th><th className="px-2 py-2">Roll</th><th className="px-2 py-2">Name</th><th className="px-2 py-2">Adm #</th></tr></thead><tbody>
        {students.map((s) => (
          <tr key={s.id} className="border-b border-line"><td className="px-2 py-2"><input type="checkbox" name="s" value={s.id} checked={on.has(s.id)} onChange={() => toggle(s.id)} aria-label={`Include ${s.name}`} /></td>
            <td className="px-2 py-2">{s.roll}</td><td className="px-2 py-2 font-medium"><label className="cursor-pointer">{s.name}</label></td><td className="px-2 py-2 text-mute">{s.adm}</td></tr>))}
      </tbody></table></div>
      <button disabled={!ready} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 dark:text-black">{mode === "graduate" ? `Graduate ${on.size} student${on.size === 1 ? "" : "s"}` : `Move ${on.size} student${on.size === 1 ? "" : "s"} up`}</button>
    </form>
  );
}
