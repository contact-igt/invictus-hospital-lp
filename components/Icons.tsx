type P = { d: string; size?: number; stroke?: string; width?: number };
export const Icon = ({ d, size = 24, stroke = "currentColor", width = 2 }: P) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" width={size} height={size} className="icon" fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

export const PATHS = {
  health: "M12 4v16M4 12h16",
  estate: "M4 11 12 4l8 7v9h-5v-6H9v6H4z",
  shop: "M5 8h14l-1 12H6L5 8ZM9 8a3 3 0 0 1 6 0",
  edu: "M2 9l10-5 10 5-10 5L2 9ZM6 11.5V17c3 2 9 2 12 0v-5.5",
  fit: "M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12",
  other: "M5 12h.01M12 12h.01M19 12h.01",
  food: "M7 3v8M4 3v5a3 3 0 0 0 6 0V3M7 11v10M17 3c-2 1-3 4-3 8h3M17 3v18",
  chat: "M21 12a8 8 0 0 1-8 8H4l2-3.5A8 8 0 1 1 21 12Z",
  arrow: "M4 12h16M13 5l7 7-7 7",
  out: "M7 17 17 7M9 7h8v8",
  tick: "m5 12.5 4.5 4.5L19 7.5",
  search: "M4.5 11a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M16 16l4.5 4.5",
  pause: "M8 5v14M16 5v14",
  play: "M7 4.5v15l12-7.5z",
  warn: "M12 4 2.5 20h19L12 4ZM12 10v4.5M12 17.5v.01",
  lock: "M7 11h10a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2ZM8 11V8a4 4 0 0 1 8 0v3",
  pencil: "M4 20l1-5L16 4l4 4L9 19l-5 1ZM14 6l4 4",
  page: "M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5",
  link: "M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.700-5.700L12 7M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.700 5.700L12 17",
  phone: "M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM11 18h2",
  clock: "M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 8v4l3 2",
  picture: "M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.500 9v.01",
  back: "M19 12H5M11 6l-6 6 6 6",
  next: "M5 12h14M13 6l6 6-6 6",
  close: "M6 6l12 12M18 6 6 18",
} as const;
