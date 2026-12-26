# Claude Code prompt

Open this folder in Claude Code and paste everything below the line.

---

Rebuild the landing page of this Next.js app to match the approved design in `design/`. It serves hospitals, real estate, e-commerce, education, fitness, restaurants and any other industry from one page. Then build the booking page and the call presentation, and extend the website check so it really covers everything the page promises.

**Read first**
- `design/landing-page.html`: source of truth for layout, copy, colours and behaviour. Open it in a browser and click the seven industry buttons. Add `?industry=estate` to its address to see another opening. Values: `health`, `estate`, `shop`, `edu`, `fit`, `food`, `other`.
- `design/packages.html`: a separate page with package prices.
- `design/check.html`: the form's second step, the check running, and the first findings. Tap through it. The findings shown are examples.
- `design/booking.html`: the booking page with its three steps.
- `design/presentation.html`: the seven slides the team shows on the call.
- `design/form-steps.html`: all form steps at once, including an error.
- `design/side-by-side-*.png`: every screen on a computer and a phone together. Match both.
- `design/desktop-1440.png`, `tablet-820.png` and `phone-390.png`: the full landing page.
- `README.md`, `app/page.tsx`, `components/AuditForm.tsx`, `app/api/audit/route.ts`, `lib/audit.ts`.

**1. The page**
- Use the design's copy word for word. Put each industry's text in one typed data file, `lib/industries.ts`, so words can be edited without touching the layout.
- Choosing an industry changes the headline, example website, example search, and wording card together, and turns the curved wall to a matching website.
- Build the wall as in the design: ten cards on a ring, seen from inside, using CSS 3D transforms and no 3D library. Turn it the short way round. Also let people drag or swipe it. Keep the "Sample design" labels on the cards that aren't client websites.
- Read `?industry=` on the server, so a real estate ad opens on real estate with no flicker. Unknown values open on `health`. Update the address when a visitor changes industry, without reloading.
- "Other" opens a small box where visitors type their own industry. Carry that text into step 2.
- The industry buttons work as proper tabs: arrow keys move between them, and screen readers announce the change. On phones the row scrolls sideways and keeps the chosen button in view.
- "Real websites" is a player: a computer frame and a phone frame that scroll the same site together, five group buttons, 15 website buttons and a Play/Pause button. Pixel Eye comes first, then Birthwave. Only the chosen group's website buttons show. The tall images are `design/images/d_*.webp` (computer) and `m_*.webp` (phone). Choosing hospitals, e-commerce, education or fitness selects the matching site. Load only the chosen site's two images, start scrolling when the section comes into view, and start paused for visitors who prefer reduced motion. Never load the real sites in an iframe.
- Birthwave is different: its site moves in layers as you scroll, which one tall image can't show. Play `d_birth.mp4` and `m_birth.mp4` instead, muted, looping and inline, with `p_d.webp` and `p_m.webp` as posters. Load them only when Birthwave is chosen. The Play/Pause button controls them too.
- Clients: four numbers and one line of 16 logos that moves slowly sideways. Keep it to one line on phones too. The logos are one picture, `design/images/logos.webp`, 6 columns by 5 rows. Keep the numbers in `lib/company.ts`. Don't animate them up from zero.
- "Fix it with anyone, or with us" is a four-step demo. Step 1 types an address and scans a sample page. Step 2 has three problems to tap. Step 3 opens the report in layers with sample times to tap. Step 4 switches between "Invictus fixes it", with a before and after slider, and "My own team". The slider is a real range input, so it works with touch and arrow keys. Keep the "Sample website" labels.
- "Want it fixed?" is a fan of eight cards. Tapping a card, the arrows or a swipe brings it to the front and changes the "Today" and "After we fix it" text below. It shows no prices. The doctor page card shows only for `health`.
- Build `/packages` from `design/packages.html`. Keep names, limits, prices and included items in `lib/packages.ts`, because prices may change. Ads that mention a price link here. The main page doesn't link to it. Each button opens WhatsApp with a message naming the package. Prices show for healthcare; with any other `?industry=`, show "Get a quote" and hide the doctor page.
- The seven check cards use the transparent 3D objects in `design/images/` (`i_lens`, `i_chat`, `i_marker`, `lock`, `i_phone`, `i_calendar`, `i_watch`). Each one is cropped by the card's edge and must never cover the "Check mine" link. "Check mine" scrolls to the form and puts the cursor in it.
- Gentle motion only: the wall turning, the objects lifting slightly on hover, and a short fade as sections appear. Turn it off for visitors who prefer reduced motion.
- Move `design/images/` into `public/` and use `next/image`. Load the fonts in `design/fonts/` with `next/font/local`. The sky and the front three wall cards load first; the rest load when needed.

**2. The form**
- Step 1 asks only for the website address, at the top and again at the bottom. Step 2 asks for name, business name, industry, email, WhatsApp number and consent. Industry is already filled in from the page; choosing "Other" shows a box to type it. Step 2 opens in a panel over the page and can be closed without losing what was typed.
- The consent box starts unticked. Keep the existing field names, so saved leads keep working, and the hidden spam field.
- Remove the design's "Design preview" message. Show the check running, then the results. Show real progress only. If the server can't report it, show "Checking your pages" instead of a made-up page count.
- Under the findings there is one main button, "Book my report call", and one small link to WhatsApp. Show up to three "Fix now" findings in full. For the rest, show only how many there are, and send the browser only that number.
- Don't send or offer the full report automatically. The full report goes to the team with the lead. The visitor sees it on the call.
- Save the lead when the findings appear, as `no_booking`. Update that same lead to `booked` with the date and time, or `asked_whatsapp`. Never save it twice.
- Handle "no problems found" and "we couldn't read this website" in the same card style.

**3. Booking and the call**
- Build `/book` from `design/booking.html`: pick a day and time, confirm, booked. Carry name, business, email, WhatsApp number and findings over from the check using a short-lived ID, never the web address. If someone opens `/book` directly, ask for those details first.
- Keep our design and use Calendly behind it: read free times from its API, and book with "Create Event Invitee". Keep `CALENDLY_TOKEN` and `CALENDLY_EVENT_TYPE` on the server. Check which Calendly plan this needs before you start and tell me.
- If the Calendly settings are missing or it returns an error, show Calendly's own booking widget inside the same page. If that fails too, show the WhatsApp button. Never show made-up times.
- Show Chennai time, and the visitor's own time if it's different. If a time is taken while they decide, say so and show the remaining ones.
- "You're booked" appears only after Calendly confirms. "Add to calendar" downloads a calendar file. "Change the time" uses Calendly's reschedule link. Say the Google Meet link was sent on WhatsApp only if WhatsApp sending is set up.
- Build `/team/report/[id]` from `design/presentation.html`, for the team only, behind a login. Fill it from the saved check: one slide for each "Fix now" finding, with a picture of the real page if one can be taken. The "after" picture and the price are added by the team before the call. Show a clear "Add price" note until then, and never show a made-up price. Arrow keys move between slides.

**4. Checks in `lib/audit.ts`**
Keep every existing check. The NMC wording checks run only for `health`. Add, for every industry:
- Google visibility: pages blocked by `robots.txt` or marked `noindex`, a missing or broken sitemap, and main pages with very little text.
- SEO: the same title on several pages, and missing picture descriptions.
- Blog: the date of the newest post, flagged when older than 6 months. If no date can be read, say so. Never guess.
- Pictures that fail to load.
- Privacy: no privacy policy link, and forms that collect personal details with no consent text or box.
- Mobile: a missing or fixed-width viewport setting. Text and button size can't be judged reliably without a real browser, so leave them to the call unless you add one.

Add one small set per industry, always marked "Review", never "Fix now":
- `estate`: no RERA registration number found on project pages; phrases such as "assured returns"; no visible price date.
- `shop`: no returns, delivery or contact page linked from the footer or product pages.
- `edu`: last year's dates on admission pages; no fees page found; claims such as "100% placement".
- `fit`: no timings, prices or branch address found.
- `other`: no phone number, address or opening hours found.
- `food`: menu offered only as a PDF or picture; no opening hours found.

Say "we didn't find", not "you don't have". Mark something "Fix now" only when it is certain. Add a test for each new check, for a site with the problem and a site without it.

**5. Leads**
Save the email, the chosen industry, the typed industry, the booking status and time, `utm_source`, `utm_campaign`, `utm_content` and `fbclid` with each lead, as text up to 200 characters. A bad or missing value must never block a lead. Fire the Meta Pixel `Lead` event only when a lead is saved.

**Don't change**
`lib/fetch-safe.ts`, which stops people using the tool to reach private servers. If a lead can't be saved, still ask the visitor to send the WhatsApp message.

**Don't add**
Testimonials, ratings, any client number that isn't in the design, countdowns, promises of a Google position, or any claim of being an official NMC or RERA audit or legal advice. Don't show prices on the main page.

**Check before you finish**
- `npx tsc --noEmit`, `npm test` and `npm run build` pass.
- Compare your page with the design images at 1440, 820 and 390px and fix the differences. No sideways scrolling at 360px.
- Open all seven `?industry=` addresses. Submit a real website, a bad phone number, a bad email and a website that doesn't exist.
- Use the page with only a keyboard.
- Go from the landing page to a confirmed test booking on a phone and a computer. Then test with the Calendly settings removed.
- Lighthouse on mobile: 90 or more for performance and accessibility.

Then tell me what you changed, what you tested, anything the page promises that the check still doesn't cover, and what I must set in `.env.local`: `LEAD_WEBHOOK_URL` or `RESEND_API_KEY`, `NEXT_PUBLIC_WHATSAPP`, `NEXT_PUBLIC_META_PIXEL_ID`, `PAGESPEED_API_KEY`, `CALENDLY_TOKEN` and `CALENDLY_EVENT_TYPE`. Don't put it online until I say so.
