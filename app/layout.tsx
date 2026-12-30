import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Tracking } from "@/components/Tracking";
import "./globals.css";

// Manrope comes as two files: everyday letters, and extended Latin with the rupee sign.
const manrope = localFont({
  src: "./fonts/Manrope-1.ttf", weight: "200 800", variable: "--f-text", display: "swap",
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF,U+2000-206F,U+2190-21FF" }],
});
const manropeExtra = localFont({
  src: "./fonts/Manrope-0.ttf", weight: "200 800", variable: "--f-extra", display: "swap", preload: false, adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+0100-02FF,U+20A0-20C0" }],
});
const serif = localFont({ src: "./fonts/InstrumentSerif-Italic.ttf", weight: "400", style: "italic", variable: "--f-serif", display: "swap", adjustFontFallback: "Times New Roman" });

export const metadata: Metadata = {
  title: "Free website check | Invictus Global Tech",
  description: "Enter your website and see what customers run into. Free, in about a minute.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#003D3A" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${manrope.variable} ${manropeExtra.variable} ${serif.variable}`}>
      <body>
        {children}
        <Tracking />
      </body>
    </html>
  );
}
