import type { Metadata } from "next";
import { SettingsView } from "@/components/panel/SettingsView";
import { teamOnly } from "@/lib/team-session";

export const metadata: Metadata = { title: "Settings | Invictus panel", robots: { index: false } };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await teamOnly("/team/settings");
  const { google } = await searchParams;
  return <SettingsView google={typeof google === "string" ? google : undefined} />;
}
