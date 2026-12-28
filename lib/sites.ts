// The 15 websites in "Real websites", and the ten cards on the curved wall.

export type SiteKey = "pixel" | "birth" | "neyani" | "namokar" | "shanti" | "rio" | "senthil" | "ophthall" | "vls" | "oavs" | "kr" | "petmart" | "phoenix" | "offer" | "book";
export type Site = {
  tab: string;
  name: string;
  about: string;
  address: string;
  url?: string;
  /** Heights of d_*.webp (1375px wide) and m_*.webp (485px wide). Without them the site plays as a video. */
  tall?: [desktop: number, phone: number];
};

export const SITES: Record<SiteKey, Site> = {
  pixel: { tab: "Pixel Eye", name: "Pixel Eye Hospitals", about: "Eye hospital, Hyderabad", address: "pixeleyehospitals.com", url: "https://pixeleyehospitals.com", tall: [2388, 2650] },
  // Moves in layers as you scroll, which one tall picture can't show: d_birth.mp4 and m_birth.mp4.
  birth: { tab: "Birthwave", name: "The Birthwave", about: "Pregnancy and birth care, Chennai", address: "thebirthwave.in", url: "https://thebirthwave.in" },
  neyani: { tab: "Neyani", name: "Neyani Eye Hospital", about: "Eye hospital, Gandhidham", address: "neyanihospital.in", url: "https://neyanihospital.in", tall: [2388, 2644] },
  namokar: { tab: "Namokar", name: "Namokar Eye & Oculoplasty Centre", about: "Eye hospital, New Delhi", address: "namokareyecare.com", url: "https://namokareyecare.com", tall: [2232, 2525] },
  shanti: { tab: "Shanti EyeTech", name: "Shanti EyeTech", about: "Eye hospital, Indore", address: "shantieyetech.com", url: "https://shantieyetech.com", tall: [2388, 2650] },
  rio: { tab: "Rio Hospital", name: "Rio Children’s Hospital", about: "Women’s and children’s hospital, Madurai", address: "riochildrenshospital.com", url: "https://riochildrenshospital.com", tall: [2279, 2657] },
  senthil: { tab: "Dr. Senthil", name: "Dr. Senthil Tamilarasan", about: "A doctor’s personal page", address: "senthil.ophthall.in", url: "https://senthil.ophthall.in", tall: [2388, 2728] },
  ophthall: { tab: "Ophthall", name: "Ophthall", about: "Eye practice consulting", address: "ophthall.in", url: "https://ophthall.in", tall: [2388, 2728] },
  vls: { tab: "VLS Academy", name: "VLS Law Academy", about: "Law education, Chennai", address: "vlslawacademy.com", url: "https://vlslawacademy.com", tall: [2388, 2728] },
  oavs: { tab: "OAVS", name: "Ophthall Academy of Vision Sciences", about: "Eye care training, Chennai", address: "oavs.ophthall.in", url: "https://oavs.ophthall.in", tall: [2388, 2728] },
  kr: { tab: "KR Institute", name: "KR Institute", about: "Healthcare training, Singapore", address: "krinstitute.sg", url: "https://krinstitute.sg", tall: [2388, 2728] },
  petmart: { tab: "MyPetMart", name: "MyPetMart", about: "E-commerce", address: "mypetmart.in", url: "https://mypetmart.in", tall: [2388, 2728] },
  phoenix: { tab: "Phoenix Fitness", name: "Phoenix Fitness", about: "Gym, Bengaluru", address: "Phoenix Fitness", tall: [2388, 2636] },
  offer: { tab: "Phoenix offer", name: "Phoenix Fitness offer page", about: "Landing page for one offer", address: "offers.phoenix-fitness.co", url: "https://offers.phoenix-fitness.co", tall: [2388, 2476] },
  book: { tab: "Book page", name: "Psychology of Medical Practice", about: "Landing page for one book", address: "senthil.ophthall.in/book", url: "https://senthil.ophthall.in/book", tall: [2388, 2728] },
};

export type GroupKey = "hosp" | "doc" | "edu" | "shop" | "land";
export const GROUPS: Record<GroupKey, { tab: string; sites: SiteKey[] }> = {
  hosp: { tab: "Hospitals", sites: ["pixel", "birth", "neyani", "namokar", "shanti", "rio"] },
  doc: { tab: "Doctors", sites: ["senthil", "ophthall"] },
  edu: { tab: "Education", sites: ["vls", "oavs", "kr"] },
  shop: { tab: "Shops and gyms", sites: ["petmart", "phoenix"] },
  land: { tab: "Landing pages", sites: ["offer", "book"] },
};

/** The first seven are in the same order as INDUSTRY_KEYS, so choosing an industry turns the wall to its card. */
export const WALL: { image: string; label: string; sample?: true; scrollHeight?: number; url?: string }[] = [
  { image: "s_pixel", label: "Pixel Eye Hospitals" },
  { image: "s_krishmirra", label: "Sri Krish Mirra Builders" },
  { image: "s_petmart", label: "MyPetMart" },
  { image: "s_vls", label: "VLS Law Academy" },
  { image: "s_phoenix", label: "Phoenix Fitness" },
  { image: "s_skythru_full", label: "SkyThru", scrollHeight: 5795, url: "https://www.skythru.in/" },
  { image: "s_kr", label: "KR Institute" },
  { image: "s_senthil", label: "Dr. Senthil Tamilarasan" },
  { image: "s_rio", label: "Rio Hospital" },
  { image: "s_birth", label: "The Birthwave" },
];
