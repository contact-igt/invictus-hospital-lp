import type { Metadata } from "next";
import { Today } from "@/components/panel/Today";
import { teamOnly } from "@/lib/team-session";

export const metadata: Metadata = { title: "Today | Invictus panel", robots: { index: false } };
export default async function Page() {
  await teamOnly("/team");
  return <Today />;
}
