import type { Metadata } from "next";
import { Leads } from "@/components/panel/Leads";
import { teamOnly } from "@/lib/team-session";

export const metadata: Metadata = { title: "Leads | Invictus panel", robots: { index: false } };
export default async function Page() {
  await teamOnly("/team/leads");
  return <Leads />;
}
