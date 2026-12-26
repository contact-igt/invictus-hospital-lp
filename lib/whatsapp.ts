export const WHATSAPP = (process.env.NEXT_PUBLIC_WHATSAPP || "916369757054").replace(/\D/g, "");
export const whatsappLink = (text?: string) => `https://wa.me/${WHATSAPP}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
