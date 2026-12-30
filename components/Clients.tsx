import { LOGOS, NUMBERS } from "@/lib/company";

const logo = ({ col, row }: { col: number; row: number }) => ({ backgroundPosition: `${col * 20}% ${row * 25}%` });

type Props = {
  title?: React.ReactNode;
  numbers?: { value: string; label: string }[];
  logos?: { name: string; col: number; row: number }[];
  /** How often the row repeats before it loops. A short row needs more, so wide screens show no gap. */
  times?: number;
  children?: React.ReactNode;
};
export function Clients({ title = <>You’ll be in <em>good company</em></>, numbers = NUMBERS, logos = LOGOS, times = 1, children }: Props) {
  const more = Array.from({ length: times * 2 - 1 }, () => logos).flat();
  return (
    <>
      <div className="wrap clients">
        <h2>{title}</h2>
        <div className="stats">
          {numbers.map((n) => <div className="stt" key={n.label}><div className="num">{n.value}</div><p>{n.label}</p></div>)}
        </div>
        {children}
      </div>
      <div className="mq">
        {/* The logos repeat, so the line can loop without a gap. The repeats are hidden from screen readers. */}
        <div className="mqt">
          {logos.map((l) => <div className="lgo" key={l.name} role="img" aria-label={l.name} style={logo(l)} />)}
          {more.map((l, i) => <div className="lgo again" key={i} aria-hidden="true" style={logo(l)} />)}
        </div>
      </div>
    </>
  );
}
