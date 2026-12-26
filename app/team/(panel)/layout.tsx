import { cookies } from "next/headers";
import { Shell } from "@/components/panel/Shell";
import { PanelState } from "@/components/panel/state";
import { snapshot } from "@/lib/snapshot";
import { sessionOk, TEAM_COOKIE } from "@/lib/team";
import "../admin.css";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  // Each page sends people who aren't signed in to the login, and remembers where they were going.
  if (!sessionOk(jar.get(TEAM_COOKIE)?.value)) return children;
  return <PanelState first={await snapshot(jar.toString())} at={Date.now()}><Shell>{children}</Shell></PanelState>;
}
