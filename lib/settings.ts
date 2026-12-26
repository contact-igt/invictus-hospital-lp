// What the team sets in the panel. Keys and passwords are never kept here.
import { DEFAULTS, type Settings } from "./crm";
import { inTurn, read, write } from "./store";

const YEARS = 10 * 365 * 86_400;
export async function panelSettings(strict = false): Promise<Settings> {
  const s = await read<Partial<Settings>>("panel-settings", strict);
  return { ...DEFAULTS, ...s, mail: { ...DEFAULTS.mail, ...s?.mail } };
}
export async function changeSettings(edit: (s: Settings) => Settings): Promise<Settings | null> {
  const done = await inTurn("lock-settings", async () => {
    const next = edit(await panelSettings(true));
    return (await write("panel-settings", next, YEARS)) ? next : null;
  });
  return done === "busy" ? null : done;
}

