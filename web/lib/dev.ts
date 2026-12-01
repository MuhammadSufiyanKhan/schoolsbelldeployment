import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { supabase } from "./supabase/server";
import { admin } from "./supabase/admin";

// Developer panel access. A login is a developer ONLY if its email is in the built-in DEV_ADMIN_EMAILS list or in the developers table
// (managed in the panel). School logins (even the principal's) never are. Every developer must ALSO pass two-factor sign-in (authenticator app).
export const devEmails = () => (process.env.DEV_ADMIN_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
export const isDevEmail = async (email: string) => devEmails().includes(email) || !!(await admin().from("developers").select("email").eq("email", email).maybeSingle()).data;
export const devUser = cache(async (): Promise<{ id: string; email: string } | null> => {
  const { data } = await (await supabase()).auth.getUser();
  const email = data.user?.email?.toLowerCase();
  return data.user && email && (await isDevEmail(email)) ? { id: data.user.id, email } : null;
});
/** Signed in with a password as an allowed developer (second factor NOT yet checked): only for the two-factor pages. */
export async function devSignedIn() { const u = await devUser(); if (!u) redirect("/dev/login"); return u; }
export const devAal = cache(async () => { const { data } = await (await supabase()).auth.mfa.getAuthenticatorAssuranceLevel(); return { current: data?.currentLevel ?? null, next: data?.nextLevel ?? null }; });
/** The door to every developer page and action: allowed developer AND second factor passed (aal2). */
export async function devGuard() {
  const u = await devSignedIn(); const a = await devAal();
  if (a.current !== "aal2") redirect(a.next === "aal2" ? "/dev/2fa" : "/dev/2fa/setup");   // has an authenticator -> enter the code; none yet -> set one up
  return u;
}

export async function devLog(email: string, action: string, target?: string, detail?: unknown) {
  await admin().from("dev_audit").insert({ actor_email: email, action, target: target ?? null, detail: detail === undefined ? null : JSON.parse(JSON.stringify(detail)) });
}
export async function devSql(q: string, write = false): Promise<{ rows?: Record<string, unknown>[]; rows_affected?: number; error?: string }> {
  const { data, error } = await admin().rpc("dev_sql", { q, allow_write: write });
  return error ? { error: error.message } : (data as { rows?: Record<string, unknown>[]; rows_affected?: number });
}

export type Col = { name: string; type: string; nullable: boolean; default: string | null; pk: boolean };
export type Meta = Record<string, Col[]>;
/** Every table of the public schema with its columns and primary key. Tables the panel may open are exactly these. */
export const getMeta = cache(async (): Promise<Meta> => {
  const r = await devSql(`select c.table_name t, c.column_name n, c.data_type ty, c.is_nullable nu, c.column_default df,
    coalesce((select true from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indisprimary and i.indrelid = format('public.%I', c.table_name)::regclass and a.attname = c.column_name), false) pk
    from information_schema.columns c join information_schema.tables x on x.table_schema = c.table_schema and x.table_name = c.table_name and x.table_type = 'BASE TABLE'
    where c.table_schema = 'public' order by c.table_name, c.ordinal_position`);
  const m: Meta = {};
  for (const x of (r.rows ?? []) as { t: string; n: string; ty: string; nu: string; df: string | null; pk: boolean }[]) (m[x.t] ??= []).push({ name: x.n, type: x.ty, nullable: x.nu === "YES", default: x.df, pk: x.pk });
  return m;
});
export const APPEND_ONLY = new Set(["audit_log", "dev_audit"]);   // the database refuses changes to these; the panel does not even offer them
