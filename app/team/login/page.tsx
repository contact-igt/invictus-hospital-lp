import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { ipOf, limiter } from "@/lib/limit";
import { newSession, passwordOk, safeNext, TEAM_COOKIE, TEAM_HOURS, teamReady } from "@/lib/team";
import "../team.css";

export const metadata: Metadata = { title: "Team login", robots: { index: false } };
const tooMany = limiter(8, 15);

async function login(form: FormData) {
  "use server";
  const next = safeNext(form.get("next"));
  const h = await headers();
  const back = (why: string) => redirect(`/team/login?why=${why}&next=${encodeURIComponent(next)}`);
  if (tooMany(ipOf(h))) back("wait");
  if (!passwordOk(String(form.get("password") ?? ""))) back("wrong");
  (await cookies()).set(TEAM_COOKIE, newSession(), { httpOnly: true, sameSite: "lax", path: "/", maxAge: TEAM_HOURS * 3600, secure: h.get("x-forwarded-proto") === "https" });
  redirect(next);
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  return (
    <main className="tl">
      <form action={login} className="tl-card">
        <h1>Team login</h1>
        {teamReady() ? (
          <>
            <input type="hidden" name="next" value={safeNext(q.next)} />
            <label htmlFor="pw">Password</label>
            <input id="pw" name="password" type="password" autoComplete="current-password" required />
            {q.why === "wrong" ? <p role="alert">That password isn’t right.</p> : q.why === "wait" ? <p role="alert">Too many tries. Wait 15 minutes, then try again.</p> : null}
            <button className="btn">Sign in</button>
          </>
        ) : <p>Set TEAM_PASSWORD, at least 10 characters, in the website’s settings to turn on the login.</p>}
      </form>
    </main>
  );
}
