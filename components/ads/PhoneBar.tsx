"use client";
import { useEffect, useState } from "react";
import { ASK_AUDIT } from "@/lib/hospital-ads";
import { whatsappLink } from "@/lib/whatsapp";
import { ToForm } from "./AuditForm";

/** On phones, once the form has scrolled away. Never while someone is typing, so it can't sit on the keyboard. */
export function PhoneBar() {
  const [past, setPast] = useState(false);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const form = document.getElementById("audit-form");
    if (!form) return;
    const seen = new IntersectionObserver(([e]) => setPast(!e.isIntersecting && e.boundingClientRect.top < 0));
    seen.observe(form);
    const look = () => setTyping(!!document.activeElement?.matches("input:not([type=range], [type=checkbox])"));
    const left = () => setTimeout(look);
    addEventListener("focusin", look);
    addEventListener("focusout", left);
    return () => {
      seen.disconnect();
      removeEventListener("focusin", look);
      removeEventListener("focusout", left);
    };
  }, []);
  return (
    <div className="ha-bar" hidden={!past || typing}>
      <ToForm className="btn">Get my free audit</ToForm>
      <a className="btn ha-mint" href={whatsappLink(ASK_AUDIT)} target="_blank" rel="noopener">WhatsApp</a>
    </div>
  );
}
