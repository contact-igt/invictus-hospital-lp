import type { Metadata } from "next";
import { Results } from "@/components/panel/Results";
import { teamOnly } from "@/lib/team-session";

export const metadata: Metadata = { title: "Results | Invictus panel", robots: { index: false } };
export default async function Page() {
  await teamOnly("/team/results");
  return <Results />;
}
