import Image from "next/image";

/** The cloud picture with its green tint. Sits behind the content of a rounded panel. */
export function Sky({ className, preload = false }: { className: string; preload?: boolean }) {
  return (
    <div className={`sky-bg ${className}`} aria-hidden="true">
      <Image src="/images/sky.webp" alt="" fill sizes="100vw" preload={preload} />
    </div>
  );
}
