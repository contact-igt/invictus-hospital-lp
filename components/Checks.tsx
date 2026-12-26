"use client";
import Image from "next/image";
import { INDUSTRIES } from "@/lib/industries";
import { Icon, PATHS } from "./Icons";
import { focusForm, useLanding } from "./Landing";

function Object3D({ file, className, w, h }: { file: string; className: string; w: number; h: number }) {
  return <Image className={`ob ${className}`} src={`/images/${file}.webp`} alt="" width={w} height={h} sizes="330px" />;
}
function CheckMine({ about }: { about: string }) {
  return (
    <a href="#check" className="go" onClick={focusForm}>
      <span className="go-dot"><Icon d={PATHS.out} size={18} width={2.6} /></span>
      <span>Check mine<span className="sr">: {about}</span></span>
    </a>
  );
}

export function Checks() {
  const { industry } = useLanding();
  const t = INDUSTRIES[industry];
  return (
    <div className="bento">
      <article className="tile t-a">
        <div className="tile-text"><h3>Do you show up<br /><span>when {t.who} search?</span></h3></div>
        <div className="serp">
          <div className="serp-q"><p>{t.search.query}</p><Icon d={PATHS.search} size={22} stroke="#007A58" width={2.4} /></div>
          <div className="serp-r"><div><p className="serp-link">{t.search.result}</p><i /></div></div>
          <div className="serp-r serp-you">
            <div><p>{t.search.you}</p><small>Shown after 38 other results</small></div>
            <b>Page 4</b>
          </div>
        </div>
        <Object3D file="i_lens" className="o-lens" w={868} h={850} />
        <CheckMine about="Google visibility" />
      </article>
      <article className="tile t-b">
        <div className="tile-text"><h3>Does the chat<br /><span>button open?</span></h3><p>We found one that opened an error page.</p></div>
        <Object3D file="i_chat" className="o-chat" w={708} h={591} />
        <CheckMine about="chat button" />
      </article>
      <article className="tile t-c">
        <div className="tile-text"><h3>{t.wording.title}<br /><span>{t.wording.title2}</span></h3><p>{t.wording.body}</p></div>
        <Object3D file="i_marker" className="o-marker" w={755} h={832} />
        <CheckMine about="wording and details" />
      </article>
      <article className="tile t-d">
        <div className="tile-text"><h3>Do your forms<br /><span>protect details?</span></h3><p>Privacy policy and consent. Main data protection duties start in May 2027.</p></div>
        <Object3D file="lock" className="o-lock" w={590} h={770} />
        <CheckMine about="privacy" />
      </article>
      <article className="tile t-e">
        <div className="tile-text"><h3>Does it fit<br /><span>a phone?</span></h3><p>Text size, buttons and forms.</p></div>
        <Object3D file="i_phone" className="o-phone" w={574} h={788} />
        <CheckMine about="mobile" />
      </article>
      <article className="tile t-f">
        <div className="tile-text"><h3>When was your<br /><span>last blog post?</span></h3><p>Old dates make you look closed.</p></div>
        <Object3D file="i_calendar" className="o-cal" w={630} h={586} />
        <CheckMine about="blog" />
      </article>
      <article className="tile t-g">
        <div className="tile-text"><h3>Titles, links<br /><span>and page speed</span></h3><p>We read up to 40 pages.</p></div>
        <Object3D file="i_watch" className="o-watch" w={665} h={816} />
        <CheckMine about="titles, links and speed" />
      </article>
    </div>
  );
}
