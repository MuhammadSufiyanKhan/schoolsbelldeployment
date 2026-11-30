import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const PUBLIC = ["/login", "/join", "/manifest.webmanifest", "/sw.js", "/icon.svg", "/dev/login", "/register-school", "/icons", "/icon-dev.svg", "/favicon-dev.ico"];   // icons must load for visitors who are not signed in
// The developer panel lives at /dev and is reachable ONLY on the developer hostname(s). On every other host /dev does not exist,
// and the developer host shows nothing but /dev. (Developers are also checked by email in lib/dev.ts on every page and action.)
const DEV_HOSTS = () => (process.env.DEV_ADMIN_HOSTS ?? "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);

// Refreshes the Supabase session cookie on every request and sends visitors without a session to /login.
// Per-role authorization happens in each page/action (lib/auth.ts) and again in the database (RLS).
export async function proxy(req: NextRequest) {
  const host = (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").split(":")[0].toLowerCase();
  const isDevHost = DEV_HOSTS().includes(host), p0 = req.nextUrl.pathname;
  if (!isDevHost && (p0 === "/dev" || p0.startsWith("/dev/"))) return new NextResponse("Not found", { status: 404 });
  if (isDevHost && !p0.startsWith("/dev") && !p0.startsWith("/_next") && !["/icon.svg", "/icon-dev.svg", "/favicon.ico", "/favicon-dev.ico"].includes(p0) && !p0.startsWith("/icons/")) return NextResponse.redirect(new URL("/dev", req.url));
  let res = NextResponse.next({ request: req });
  const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  // getClaims() checks the token signature locally (and refreshes it when it has expired) instead of calling Supabase Auth on every request.
  let user: unknown = (await sb.auth.getClaims()).data?.claims;
  if (!user && req.cookies.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"))) {
    // A session cookie exists but checking it locally failed (for example fetching Supabase's signing keys hiccupped).
    // Never send someone to the login page for that: ask Supabase directly before deciding.
    user = (await sb.auth.getUser()).data.user;
  }
  const path = req.nextUrl.pathname;
  if (!user && !PUBLIC.some((p) => path === p || path.startsWith(p + "/"))) return NextResponse.redirect(new URL(path.startsWith("/dev") ? "/dev/login" : "/login", req.url));
  return res;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
