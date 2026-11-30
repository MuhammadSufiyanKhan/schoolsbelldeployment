import { NextResponse } from "next/server";
import { getActiveProfile, can } from "@/lib/auth";
import { supabase } from "@/lib/supabase/server";
import { monthOf, nextMonthStart, csvCell } from "@/lib/att-history";

// CSV of one month. Runs as the signed-in person, so row level security decides what is included (a teacher only gets their own classes).
export async function GET(req: Request) {
  const p = await getActiveProfile(); if (!p) return new NextResponse("Sign in first", { status: 401 });
  const u = new URL(req.url); const type = u.searchParams.get("type"); const month = monthOf(u.searchParams.get("month") ?? undefined);
  const sb = await supabase(); const rows: unknown[][] = [];
  if (type === "staff") {
    if (!(await can("staff_attendance", "view"))) return new NextResponse("No access", { status: 403 });
    const [{ data: st }, { data: at }] = await Promise.all([sb.from("staff").select("id,emp_no,full_name,designation"), sb.from("staff_attendance").select("staff_id,date,status").gte("date", `${month}-01`).lt("date", nextMonthStart(month)).order("date").limit(50000)]);
    rows.push(["Date", "Employee no", "Name", "Designation", "Status"]);
    for (const a of at ?? []) { const s = st?.find((x) => x.id === a.staff_id); rows.push([a.date, s?.emp_no, s?.full_name, s?.designation, { P: "Present", A: "Absent", L: "Leave" }[a.status as string] ?? a.status]); }
  } else {
    if (!(await can("attendance", "view"))) return new NextResponse("No access", { status: 403 });
    const cls = u.searchParams.get("class_id") ?? "";
    let q = sb.from("attendance").select("student_id,class_id,date,status,method").gte("date", `${month}-01`).lt("date", nextMonthStart(month)).order("date").limit(50000); if (cls) q = q.eq("class_id", cls);
    const [{ data: at }, { data: st }, { data: cl }] = await Promise.all([q, sb.from("students").select("id,admission_no,full_name"), sb.from("classes").select("id,name,section")]);
    rows.push(["Date", "Class", "Admission no", "Student", "Status", "Method"]);
    for (const a of at ?? []) { const s = st?.find((x) => x.id === a.student_id), c = cl?.find((x) => x.id === a.class_id); rows.push([a.date, c ? `${c.name}-${c.section}` : "", s?.admission_no, s?.full_name, { P: "Present", A: "Absent", L: "Late", LV: "Leave" }[a.status as string] ?? a.status, a.method]); }
  }
  return new NextResponse("﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${type === "staff" ? "staff" : "student"}-attendance-${month}.csv"` } });
}
