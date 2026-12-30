"use client";
import { TYPE_NAMES, typeOf, type LeadType, type Row } from "@/lib/crm";
import { usePanel } from "./state";

/** Which of the two pages a lead came from. */
export const Kind = ({ r }: { r: Pick<Row, "type"> }) => <span className={`p-kd ${typeOf(r) === "ads" ? "p-ads" : ""}`}>{TYPE_NAMES[typeOf(r)]}</span>;
export const ofKind = (rows: Row[], kind: LeadType | "") => (kind ? rows.filter((r) => typeOf(r) === kind) : rows);
/** All, Website check or Ads audit. The choice stays the same on Today, Leads and Calls. */
export function KindFilter({ onPick }: { onPick?: () => void }) {
  const { kind, setKind } = usePanel();
  return (
    <div className="p-fl p-kf" role="group" aria-label="Type of lead">
      {([["", "All"], ["website", TYPE_NAMES.website], ["ads", TYPE_NAMES.ads]] as const).map(([k, name]) => <button type="button" key={name} className={`p-ch ${kind === k ? "p-on" : ""}`} aria-pressed={kind === k} onClick={() => (setKind(k), onPick?.())}>{name}</button>)}
    </div>
  );
}
