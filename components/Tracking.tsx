"use client";
import { usePathname } from "next/navigation";
import Script from "next/script";

const pixel = process.env.NEXT_PUBLIC_META_PIXEL_ID;

/** Each landing page has its own Clarity project. The ads audit's covers its booking, privacy and terms pages too. */
const ADS_PAGES = /^\/(hospital-ads|privacy|terms)(\/|$)/;
const clarityFor = (path: string) => (ADS_PAGES.test(path) ? "1014vbn0ot5" : "100zz9uhpak");

/** Meta Pixel and Clarity, on the public pages only. The team's panel holds other people's details, so nothing loads there. */
export function Tracking() {
  const path = usePathname();
  if (path.startsWith("/team")) return null;
  return (
    <>
      {pixel && /^\d+$/.test(pixel) ? (
        <>
          <Script id="meta-pixel">{`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixel}');fbq('track','PageView');`}</Script>
          <noscript>
            <img height="1" width="1" style={{ display: "none" }} alt="" src={`https://www.facebook.com/tr?id=${pixel}&ev=PageView&noscript=1`} />
          </noscript>
        </>
      ) : null}
      {/* Never id="clarity": the browser would make window.clarity this tag, and Clarity would stop with an error. */}
      <Script id="ms-clarity">{`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${clarityFor(path)}");`}</Script>
    </>
  );
}
