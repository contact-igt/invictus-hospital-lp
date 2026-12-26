import { LOGOS, NUMBERS } from "@/lib/company";

const logo = ({ col, row }: { col: number; row: number }) => ({ backgroundPosition: `${col * 20}% ${row * 25}%` });

export function Clients() {
  return (
    <>
      <div className="wrap clients">
        <h2>You’ll be in <em>good company</em></h2>
        <div className="stats">
          {NUMBERS.map((n) => <div className="stt" key={n.label}><div className="num">{n.value}</div><p>{n.label}</p></div>)}
        </div>
      </div>
      <div className="mq">
        {/* Two copies, so the line can loop without a gap. The second is hidden from screen readers. */}
        <div className="mqt">
          {LOGOS.map((l) => <div className="lgo" key={l.name} role="img" aria-label={l.name} style={logo(l)} />)}
          {LOGOS.map((l) => <div className="lgo again" key={l.name} aria-hidden="true" style={logo(l)} />)}
        </div>
      </div>
    </>
  );
}
