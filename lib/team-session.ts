import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sessionOk, TEAM_COOKIE } from "./team";

/** Sends anyone who isn't signed in to the login page, before any lead is read. */
export async function teamOnly(next: string) {
  if (!sessionOk((await cookies()).get(TEAM_COOKIE)?.value)) redirect(`/team/login?next=${encodeURIComponent(next)}`);
}
