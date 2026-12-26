"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { TEAM_COOKIE } from "@/lib/team";

export async function signOut() {
  (await cookies()).delete(TEAM_COOKIE);
  redirect("/team/login");
}
