# Website check

A landing page and an automatic website checker for hospitals, real estate, e-commerce, education, fitness, restaurants and any other business. It also books the report call and makes the slides for it.

| Page | What it is |
| --- | --- |
| `/` | The landing page and the free check |
| `/packages` | Packages side by side. Not linked from the landing page |
| `/book` | Books the report call in Calendly |
| `/admin` | The admin panel, behind a login. Opens `/team`: numbers, leads and appointments |
| `/team/report/…` | The slides for one call. Use the arrow keys |

Add `?industry=` to the address of `/` or `/packages` to open on one industry: `health`, `estate`, `shop`, `edu`, `fit`, `food` or `other`. Prices show for `health` only.

Words for each industry are in `lib/industries.ts`. Package names, prices and items are in `lib/packages.ts`. The words on the call slides are in `lib/report-words.ts`.

A visitor enters a website address. The checker reads up to 40 public pages and shows up to three problems. The browser gets only a count of the rest. Your team gets the full report.

## Put it live

1. Import this repository in Vercel.
2. In Vercel, add Upstash Redis to the project. Without it, bookings and team reports don't work on Vercel.
3. Copy the settings from `.env.example` into Vercel's environment variables.
4. Set at least one place for leads to go:
   - `LEAD_WEBHOOK_URL`: receives the lead, the report and a ready-to-send message as JSON. A booking or a WhatsApp tap sends the same `leadId` again with `event: "updated"`, so update that row in place of adding one.
   - `RESEND_API_KEY` and `LEAD_EMAIL_TO`: emails you each new lead, and again when it books, asks on WhatsApp or cancels. Without your own domain in Resend, emails reach only the address your Resend account uses. Use **Send a test email** in the admin panel to check it.
5. Set the Calendly settings and `TEAM_PASSWORD`.
6. Confirm that `NEXT_PUBLIC_WHATSAPP` is a number that is on WhatsApp.
7. Run a check on your own website, book a call, and confirm both arrive before starting ads.

Without step 4, leads are not sent to you. The page then asks the visitor to send a WhatsApp message.

## If Calendly stops working

The booking page uses its own design while Calendly answers. If it doesn't, the page opens Calendly's own calendar from `CALENDLY_LINK`. If that doesn't open either, it shows a WhatsApp button. It never shows times that didn't come from Calendly.

Calendly's Free plan allows 5 bookings a day this way.

## Admin panel

- **Dashboard:** leads, booked calls, industries, ad sources and the most common problems, for 7, 30 or 90 days.
- **Leads:** search every lead, then open one for its contact details, full findings and whether its email reached you.
- **Appointments:** calls coming up, past and cancelled. It asks Calendly for changes when you open the page. Only calls booked through this website appear.

## Before a call

Open **Slides** from the lead or the appointment. Under the slides, open **Prepare** to add the price and the "after" picture. Until you do, the slides say "Add price" and "Add the “after” picture".

## Use it for prospecting

    npm install
    npm run audit -- example.com
    npm run audit -- sites.txt
    npm run audit -- example.com estate

`sites.txt` holds one address per line. Each site gets a report in `reports/`, with a message to send. This reads up to 100 pages a site.

## What it can and can't tell you

- "Fix now" means a clear technical fault. "Review" means a person should look, because it may be intentional.
- It checks how WhatsApp links are written. It can't confirm that a number is registered on WhatsApp.
- It can't judge text or button size on a phone. It checks only the page's phone screen setting.
- It can't judge spelling, medical facts, testimonials or design, and it doesn't submit forms.
- Some websites block automatic checks or draw their pages by script. The report says so when it notices.
- Wording is flagged for review. It is not a ruling on NMC compliance.
- Checks, bookings and prices are deleted after 90 days.
- The limit of 5 checks an hour per visitor is kept by each server on its own. Add a shared limit, such as Vercel Firewall, before spending heavily on ads.

## Develop

    npm run dev
    npm test

To try booking without making a real one, run `npx tsx test/calendly.ts 4010` and set `CALENDLY_API_URL=http://127.0.0.1:4010`, with any words as the token and event type.

Styles are plain CSS in `app/globals.css`, `app/book/book.css` and `app/team/team.css`. Checks are in `lib/audit.ts`, and the ones for a single industry are in `lib/industry-checks.ts`.

The approved design is in `design/`. Its pictures now live in `public/images`, and `design/images` links to them.
