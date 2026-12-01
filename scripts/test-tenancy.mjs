// Proves that schools cannot see or change each other's data. Creates two throwaway schools (with sample data and a principal each),
// signs in as each principal through the public API (so row level security applies exactly as for real users), then removes everything.
// Run:  node --env-file=web/.env.local scripts/test-tenancy.mjs        (needs SUPABASE_SERVICE_ROLE_KEY: this is an administrator's tool)
import { createRequire } from "node:module";
const { createClient } = createRequire(import.meta.url)("../web/node_modules/@supabase/supabase-js");   // installed with the web app
import crypto from "node:crypto";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !ANON || !SERVICE) { console.error("Missing Supabase settings"); process.exit(2); }
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const svc = createClient(URL, SERVICE, opts);
const tag = crypto.randomBytes(3).toString("hex"), pw = "Tt" + crypto.randomBytes(8).toString("hex") + "1";
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log(c ? "PASS" : "FAIL", m); };
const made = [];   // { school, user }

async function mkSchool(label) {
  const slug = `tt-${label}-${tag}`;
  const r = await svc.rpc("dev_create_school", { p_name: `Tenancy test ${label}`, p_slug: slug, p_campus: "Main" }); if (r.error) throw r.error;
  const { school_id, campus_id } = r.data;
  await svc.from("schools").update({ mfa_policy: "off" }).eq("id", school_id);   // this test signs in with passwords only; two-step is tested separately
  const email = `tt-${label}-${tag}@schoolwell.test`;
  const u = await svc.auth.admin.createUser({ email, password: pw, email_confirm: true }); if (u.error) throw u.error;
  await svc.from("profiles").insert({ id: u.data.user.id, school_id, campus_id: null, role: "super_admin", full_name: `Principal ${label}`, must_change_password: false });
  const s = await svc.rpc("dev_seed_demo", { sch: school_id, camp: campus_id }); if (s.error) throw s.error;
  made.push({ school_id, user: u.data.user.id });
  const client = createClient(URL, ANON, opts); const si = await client.auth.signInWithPassword({ email, password: pw }); if (si.error) throw si.error;
  return { label, school_id, campus_id, client };
}
try {
  const tables = ((await svc.rpc("dev_sql", { q: "select c.table_name t from information_schema.columns c join information_schema.tables x on x.table_name=c.table_name and x.table_schema=c.table_schema and x.table_type='BASE TABLE' where c.table_schema='public' and c.column_name='school_id' and c.table_name not in ('dev_audit') order by 1", allow_write: false })).data.rows).map((r) => r.t);
  const { data: real } = await svc.from("schools").select("id,name").not("slug", "like", "tt-%");
  const A = await mkSchool("a"), B = await mkSchool("b");
  console.log(`Checking ${tables.length} tables with two test schools and ${real.length} existing school(s)\n`);
  for (const me of [A, B]) {
    const other = me === A ? B : A; let leaks = 0, own = 0;
    for (const t of tables) {
      const { data, error } = await me.client.from(t).select("school_id").limit(5000);
      if (error) continue;                                   // a table this role may not read at all is also isolation
      own += data.filter((r) => r.school_id === me.school_id).length;
      leaks += data.filter((r) => r.school_id !== me.school_id).length;
    }
    ok(own > 100, `${me.label.toUpperCase()}: can read its own data (${own} rows across all tables)`);
    ok(leaks === 0, `${me.label.toUpperCase()}: sees ZERO rows of any other school (${leaks} leaked)`);
    // direct attempts on the other school's records
    const { data: st } = await svc.from("students").select("id").eq("school_id", other.school_id).limit(1).single();
    const peek = await me.client.from("students").select("id").eq("id", st.id);
    ok((peek.data ?? []).length === 0, `${me.label.toUpperCase()}: cannot fetch the other school's student by id`);
    const edit = await me.client.from("students").update({ full_name: "HACKED" }).eq("id", st.id).select();
    ok((edit.data ?? []).length === 0, `${me.label.toUpperCase()}: cannot edit the other school's student`);
    const del = await me.client.from("students").delete().eq("id", st.id).select();
    ok((del.data ?? []).length === 0, `${me.label.toUpperCase()}: cannot delete the other school's student`);
    const ins = await me.client.from("notices").insert({ school_id: other.school_id, campus_id: other.campus_id, title: "x", body: "x", audience: "all" });
    ok(!!ins.error, `${me.label.toUpperCase()}: cannot post a notice into the other school`);
    const pr = await me.client.from("profiles").select("id").neq("school_id", me.school_id);
    ok((pr.data ?? []).length === 0, `${me.label.toUpperCase()}: cannot list another school's logins`);
    const sc = await me.client.from("schools").select("id");
    ok((sc.data ?? []).length === 1 && sc.data[0].id === me.school_id, `${me.label.toUpperCase()}: sees only its own school record`);
    const perm = await me.client.from("role_permissions").update({ can_view: false }).eq("school_id", other.school_id).select();
    ok((perm.data ?? []).length === 0, `${me.label.toUpperCase()}: cannot change the other school's permissions`);
    for (const r of real) { const x = await me.client.from("students").select("id", { count: "exact", head: true }).eq("school_id", r.id); ok((x.count ?? 0) === 0, `${me.label.toUpperCase()}: cannot see the existing school "${r.name}" (students)`); }
  }
  // both schools use the same admission numbers (DEMO-1-01 ...): that must be allowed and must not mix them up
  const sameNo = await svc.from("students").select("school_id").eq("admission_no", "DEMO-1-01").in("school_id", [A.school_id, B.school_id]);
  ok((sameNo.data ?? []).length === 2, "two schools can both have admission number DEMO-1-01 without clashing");
} catch (e) { fails++; console.log("ERROR", e.message ?? e); }
finally {
  for (const m of made) { await svc.rpc("dev_delete_school", { sch: m.school_id }); await svc.auth.admin.deleteUser(m.user); }
  const left = await svc.from("schools").select("id", { count: "exact", head: true }).like("slug", "tt-%");
  console.log(`\nCleaned up (${left.count ?? 0} test schools left)`);
}
console.log(fails ? `\n${fails} FAILED` : "\nAll isolation checks passed"); process.exit(fails ? 1 : 0);
