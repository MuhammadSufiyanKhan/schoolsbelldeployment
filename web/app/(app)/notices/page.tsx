import { redirect } from "next/navigation";
import { requireProfile, can, activeCampus } from "@/lib/auth";
import { supabase } from "@/lib/supabase/server";
import Speak from "@/components/speak";
import ConfirmButton from "@/components/confirm-button";
import { Card, PageHeader, Btn, Field, Flash, str, first, type SP } from "@/components/ui";

async function post(fd: FormData) {
  "use server";
  const p = await requireProfile();
  if (!(await can("notices", "add"))) redirect("/notices");
  const campus = await activeCampus();
  const wholeSchool = fd.get("whole") === "on" && !p.campus_id;
  const { error } = await (await supabase()).from("notices").insert({
    school_id: p.school_id, campus_id: wholeSchool ? null : campus?.id ?? null, title: str(fd, "title"), body: str(fd, "body"), audience: str(fd, "audience"), created_by: p.id,
  });
  redirect(`/notices?msg=${error ? encodeURIComponent(error.message) : "Posted"}`);
}

// Only the person who posted a notice can delete it. The database rule (notices_delete_own) enforces this too; the id check here
// just gives a clear message instead of silently deleting nothing.
async function remove(fd: FormData) {
  "use server";
  const p = await requireProfile();
  const { data } = await (await supabase()).from("notices").delete().eq("id", str(fd, "id")).eq("created_by", p.id).select("id");
  redirect(`/notices?msg=${data?.length ? "Notice+deleted" : "You+can+only+delete+notices+you+posted"}`);
}

export default async function Notices({ searchParams }: { searchParams: SP }) {
  const p = await requireProfile();
  const sp = await searchParams;
  const { data: rows } = await (await supabase()).from("notices").select("id,title,body,audience,created_at,created_by").order("created_at", { ascending: false });
  const w = await can("notices", "add");
  return (
    <>
      <PageHeader title="Notices" />
      <Flash msg={first(sp.msg)} />
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-3">{(rows ?? []).map((a) => <Card key={a.id}><h2 className="font-semibold">{a.title}</h2><p className="mt-1 whitespace-pre-wrap text-sm">{a.body}</p><p className="mt-2 flex items-center gap-3 text-xs text-mute">{a.created_at.slice(0, 10)} · for {a.audience}{a.created_by === p.id && <span className="rounded bg-brand/15 px-1.5 py-0.5 font-semibold text-brand">posted by you</span>}<Speak text={`${a.title}. ${a.body}`} label="Read aloud" />{a.created_by === p.id && <form action={remove} className="ml-auto"><input type="hidden" name="id" value={a.id} /><ConfirmButton message="Delete this notice for everyone? This cannot be undone." className="text-red-600 underline">Delete</ConfirmButton></form>}</p></Card>)}{!rows?.length && <p className="text-sm text-mute">No notices.</p>}</div>
        {w && <Card><h2 className="mb-3 font-semibold">New notice</h2><form action={post} className="space-y-3"><Field label="Title"><input name="title" required /></Field><Field label="Message"><textarea name="body" rows={4} required /></Field>
          <Field label="Audience"><select name="audience"><option value="all">Everyone</option><option value="staff">Staff only</option><option value="parents">Parents & students</option></select></Field>
          {!p.campus_id && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="whole" /> Whole school (all campuses)</label>}<Btn>Post</Btn></form></Card>}
      </div>
    </>
  );
}
