import type { Metadata } from "next";
import { Calls } from "@/components/panel/Calls";
import { teamOnly } from "@/lib/team-session";

export const metadata: Metadata = { title: "Calls | Invictus panel", robots: { index: false } };
export default async function Page() {
  await teamOnly("/team/calls");
  return <Calls />;
}
