# Website check

A landing page and an automatic website checker for hospitals, real estate, e-commerce, education, fitness, restaurants and any other business. It also books the report call and makes the slides for it.

| Page | What it is |
| --- | --- |
| `/` | The landing page and the free check |
| `/packages` | Packages side by side. Not linked from the landing page |
| `/book` | Books the report call in Google Calendar or Calendly |
| `/hospital-ads` | The landing page for a free audit of a hospital's Google and Meta ads |
| `/hospital-ads/book` | Pick a time for that audit, change it, and see the details |
| `/privacy` | The privacy page. A draft until its wording is approved |
| `/terms` | The terms for the free audit and call |
| `/admin` | The admin panel, behind a login. Opens `/team`: today, leads, calls, results and settings |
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
   - `RESEND_API_KEY` and `LEAD_EMAIL_TO`: emails you each new lead, and each call that is booked, moved or cancelled. Without your own domain in Resend, emails reach only the address your Resend account uses. Use **Send a test email** in the panel’s Settings to check it.
5. Set `TEAM_PASSWORD`, then choose how visitors book: connect Google Calendar (see below), or set the Calendly settings. Calendly is used when both are there.
6. Confirm that `NEXT_PUBLIC_WHATSAPP` is a number that is on WhatsApp.
7. Run a check on your own website, book a call, and confirm both arrive before starting ads.

Without step 4, leads are not sent to you. The page then asks the visitor to send a WhatsApp message.

## Hospital ads audit

Its words, numbers, case studies and questions are in `lib/hospital-ads.ts`. The video, Google Partner badge, Google rating and client quote stay hidden while they are `null` there.

- A lead is saved as soon as the form is sent, with the type **Ads audit**. Leads without a type are website checks. Nothing in the database has to be changed.
- `CALENDLY_ADS_EVENT_TYPE` is optional. Without it, the call uses `CALENDLY_EVENT_TYPE`.
- Visitors get an email only when `RESEND_API_KEY` and `LEAD_EMAIL_FROM` are both set. The sender must be on a domain you verified in Resend.
- The Meta Pixel gets `Lead` and `Schedule` with `content_name: "Hospital ads audit"`, and no personal details. It does nothing without `NEXT_PUBLIC_META_PIXEL_ID`.
- Microsoft Clarity: the ads audit pages use project `1014vbn0ot5`, the website audit keeps `100zz9uhpak` (`components/Tracking.tsx`). The form and booking box are masked, and nothing loads on `/team`.

## If Calendly stops working

The booking page uses its own design while Calendly answers. If it doesn't, the page opens Calendly's own calendar from `CALENDLY_LINK`. If that doesn't open either, it shows a WhatsApp button. It never shows times that didn't come from Calendly.

Calendly's Free plan allows 5 bookings a day this way.

## Admin panel

- **Today:** who to call back first, and the next calls.
- **Leads:** every lead there ever was. Filter by status, spam or when it came in, search, add by hand, download what the filters show. Each lead has its stage, call, findings, message, notes and history.
- **Ads audits:** choose All, Website check or Ads audit on Today, Leads and Calls. An ads audit has its own checklists and notes for before, during and after the call. They save by themselves. Totals only, no patient names.
- **Calls:** a week calendar and a list. Click a call to move or cancel it, or a free slot to add one.
- **Results:** leads, calls, clients and money won, for 7, 30 or 90 days, or all time. Spam isn’t counted.
- **Settings:** connections, emails, team, call hours and days off.

Everyone signs in with the same password, then picks their name. History shows the name they picked, so it is a record for a team that trusts each other, not proof.

### How a change to a call works

1. It is held for 6 seconds, while "Undo" shows. Nothing is sent before that.
2. For a call booked in Calendly, the new time is booked first and the old one cancelled after. If the old one can't be cancelled, the call shows a warning and "Try again".
3. You get one email. Website check clients get no email from this website, only Google's invitation when they booked in Google Calendar. The panel opens WhatsApp with the message, and a person sends it.
4. Calls added by hand are not put in Calendly. They go to Google Calendar, if it is connected. Calendly adds its own calls to the calendar.

### Google Calendar

1. In [Google Cloud](https://console.cloud.google.com), signed in with the account whose calendar it is, create a project and enable the Google Calendar API.
2. Under Google Auth Platform, set the audience to Internal. A personal Gmail address can't choose that: choose External and press **Publish app**. Left in testing, Google ends the connection after 7 days.
3. Create a client of the type Web application. Add `<SITE_URL>/api/google/callback` as an authorized redirect URI. Add one for each place it runs, such as `http://localhost:3000/api/google/callback`.
4. Put the two keys in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, restart, then press Connect in Settings.

Without the Calendly settings, visitors then book straight in this calendar:

- They see the call hours from Settings, from 2 hours to 60 days ahead, without days off, your calls, and times your main calendar shows as busy. Only the times of your events are read, not what they are about.
- The call is in your calendar, with a Google Meet link, before the page says "You're booked". Google emails the visitor the invitation, and again when you move or cancel the call in the panel.
- The visitor can read the invitation, so it never holds your notes. Those stay in the panel.
- To invite the teammate who takes the call too, add their address under Team in Settings. The visitor can see it.
- Change calls in the panel. The panel doesn't see changes made in Google Calendar.

Sites that share one database share this connection, so give them the same Google settings. The connection is saved encrypted. Changing `GOOGLE_CLIENT_SECRET` ends it, so connect again after that.

### Calendly changes at once

Once the site is online, press **Show Calendly changes at once** in Settings. Until then the panel asks Calendly when someone opens it.

### Morning email

`vercel.json` starts it once a day at 4:00 UTC, which is 9:30 am in India. On Vercel's Hobby plan it can arrive any time up to 10:29 am. It needs `CRON_SECRET`.

## Before a call

Open **Slides** from the lead or the next call. Under the slides, open **Prepare** to add the price and the "after" picture. Until you do, the slides say "Add price" and "Add the “after” picture".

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
- Leads are never deleted, with their report, calls and price. To delete one for someone who asks, remove it from the database by hand: the key `lead-<id>`, `after-<id>`, and the field `<id>` in `lead-rows`.
- The limit of 5 checks an hour per visitor is kept by each server on its own. Add a shared limit, such as Vercel Firewall, before spending heavily on ads.

## Develop

    npm run dev
    npm run lint
    npm test

To try booking without making a real one, run `npx tsx test/calendly.ts 4010` and set `CALENDLY_API_URL=http://127.0.0.1:4010`, with any words as the token and event type.

For Google Calendar, run `npx tsx test/google.ts 4020` and set `GOOGLE_ACCOUNTS_URL`, `GOOGLE_OAUTH_URL` and `GOOGLE_API_URL` to `http://127.0.0.1:4020`. For emails, `RESEND_API_URL` does the same.

Styles are plain CSS in `app/globals.css`, `app/book/book.css`, `app/team/team.css` and `app/team/admin.css`. The panel's screens are in `components/panel/`, its rules in `lib/crm.ts` and `lib/changes.ts`. Checks are in `lib/audit.ts`, and the ones for a single industry are in `lib/industry-checks.ts`.

The approved design is in `design/`. Its pictures now live in `public/images`, and `design/images` links to them.
