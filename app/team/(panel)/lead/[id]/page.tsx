import type { Metadata } from "next";
import { Leads } from "@/components/panel/Leads";
import { teamOnly } from "@/lib/team-session";

export const metadata: Metadata = { title: "Lead | Invictus panel", robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await teamOnly(`/team/lead/${(await params).id}`);
  return <Leads />;
}
