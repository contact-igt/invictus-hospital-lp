"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { emailTest, type EmailResult } from "@/lib/email";
import { limiter } from "@/lib/limit";
import { sessionOk, TEAM_COOKIE } from "@/lib/team";

const tooMany = limiter(5, 10);

export async function signOut() {
  (await cookies()).delete(TEAM_COOKIE);
  redirect("/team/login");
}
export async function sendTest(): Promise<EmailResult> {
  if (!sessionOk((await cookies()).get(TEAM_COOKIE)?.value)) return { ok: false, why: "Please sign in again." };
  if (tooMany("team")) return { ok: false, why: "Wait 10 minutes before the next test." };
  return emailTest();
}
