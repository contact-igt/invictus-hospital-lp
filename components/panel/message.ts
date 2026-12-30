import { hasBooked, hostOf, isDayOff, problemsOf, typeOf, type Row, type Settings } from "@/lib/crm";
import { addDays, dayKey } from "@/lib/times";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** The first message to a lead. The team can change it before it goes to WhatsApp. */
export function firstMessage(r: Row, me: string | null, s: Settings, now: number): string {
  const days: string[] = [];
  for (let d = addDays(dayKey(new Date(now).toISOString()), 1), i = 0; days.length < 2 && i < 14; d = addDays(d, 1), i++) if (!isDayOff(s, d)) days.push(DAYS[new Date(`${d}T00:00:00Z`).getUTCDay()]);
  const ask = days.length ? ` Is ${days.join(" or ")} good for you?` : "";
  const hello = `Hi ${r.lead.name}, this is ${me ?? s.team[0].name} from Invictus Global Tech.`;
  if (typeOf(r) === "ads") return `${hello} You asked us for the free audit of ${r.lead.hospital}’s Google and Meta ads. ${hasBooked(r) ? "Is there anything you’d like us to look at first?" : `Can we do it on a 30-minute call?${ask}`}`;
  const site = hostOf(r.lead.website);
  if (r.addedBy || !site) return `${hello} Can I show you how your website could bring you more enquiries, on a short call?${ask}`;
  const first = r.checked ? problemsOf(r)[0] : undefined;
  if (!first) return `${hello} You asked us to check ${site}. ${r.checked ? "I would like to go through it with you" : "I looked at it by hand"}. Can I show you on a short call?${ask}`;
  // Names such as "WhatsApp" or "RERA" keep their capital.
  const problem = /^[A-Z][a-z]+(?:\s|$)/.test(first) && !/^(WhatsApp|Google|Facebook)/.test(first) ? first[0].toLowerCase() + first.slice(1) : first;
  return `${hello} You asked us to check ${site}. We found something worth ${r.fix ? "fixing" : "a look"}: ${problem.replace(/\.$/, "")}. Can I show you on a short call?${ask}`;
}
