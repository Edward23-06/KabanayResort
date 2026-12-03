# Kabanay Beach Resort — Booking & Management System

Node.js + Express + MySQL. Public beach-resort website with guest booking (no customer accounts) and an Admin/Staff management dashboard.

**Branding:** palette taken from the Kabanay logo (greens from light to deep forest, with sunset orange as the accent). Logo files: `public/images/kabanay-logo.svg` (for light backgrounds) and `kabanay-logo-light.svg` (for dark backgrounds). Photos: `image_1.jpg` (hero), `image_2.jpg` (page headers / about).

> Seed rooms, services, packages and prices are **sample data**. Replace them in the admin panel, and fill in address, phone, email, social links and payment details under Admin → Settings before going live. No testimonials are seeded; only real guest reviews should appear.

## 1. Requirements
- Node.js 18+ and npm
- MySQL 8+

## 2. Setup
```bash
# 1) create database + tables + sample data
mysql -u root -p < database/schema.sql
mysql -u root -p < database/seed.sql

# 2) install dependencies
npm install

# 3) configure environment
cp .env.example .env      # then edit DB_* and SESSION_SECRET
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"   # paste as SESSION_SECRET

# 4) create the first Admin account (prompts for name, username, email, password)
npm run create-admin

# 5) start
npm run dev        # or: npm start
```
Open http://localhost:3000 (website) and http://localhost:3000/admin/login (Admin **and** Staff sign in here; they are redirected to `/admin/dashboard` or `/staff/dashboard` by role).

Create Staff accounts in **Staff Management** (choose which modules each staff member may access).

## 3. Images
Any missing image falls back to `images/kabanay-logo.svg`. Room/service/gallery images are uploaded from the admin panel into `uploads/`. The seed gallery and the first two rooms use the bundled `image_1.jpg` / `image_2.jpg`.

## 4. Configure the resort
Admin → **Settings**: resort name, address, phone, email, social links, Google Maps embed URL, payment instructions (shown to guests after booking), and About page text.

## 5. Email (optional)
Set `SMTP_*` and `MAIL_FROM` in `.env`. If `SMTP_HOST` is empty, emails are skipped and nothing breaks.

## 6. How it works
- **Guest booking**: `/rooms` → `/booking` (room & dates → guest details → packages/services → review) → `/confirmation`. Reference format `KAB-2026-000001`, status `Pending`, payment `Unpaid`.
- **Availability & quantity**: each room/cottage has a **Quantity** (number of identical units, set in Admin → Rooms). Guests choose how many units to book; a booking is accepted only if enough units are free on every night of the stay (Pending/Confirmed/Checked-in bookings use up units; Cancelled/Rejected/Checked-out do not). Price = rate × nights × quantity, and the guest limit = guests per unit × quantity. Re-checked inside a transaction with the room row locked, so simultaneous requests cannot oversell.
- **Upgrading an existing database**: run `database/migrations/001_add_quantity.sql` once (existing rooms/bookings default to 1 unit).
- **Check My Booking** (`/check-booking`): needs reference **and** email. Guests can print/download PDF and submit payment proof.
- **Payments**: guest submissions are `Pending Verification`; only Admin/Staff approve → `Paid`. Booking payment status is recomputed (Paid / Partially Paid / Pending Verification / Rejected / Refunded). Reports count only verified payments as revenue received.
- **Proof of payment files** are private (not served from `/uploads`); staff view them via the authenticated payments screen.
- **Roles**: Admin = everything. Staff = dashboard + only the modules granted to them. Staff Management, Activity Logs and Settings are Admin-only.

## 4. API overview
`/api/auth /rooms /bookings /customers /payments /services /packages /reviews /blog /gallery /faqs /testimonials /staff /contact /reports /notifications /activity-logs /settings /dashboard`
Public: GET lists for rooms/services/packages/gallery/faqs/testimonials/blog, `POST /bookings/quote|/|lookup|payment`, `POST /contact`, `POST /reviews`, blog comments. Everything under `/…/manage` and all writes require an Admin/Staff session + CSRF token (`X-CSRF-Token`, from `GET /api/csrf-token`).

## 5. Security notes
bcrypt (cost 12) • sessions in MySQL, httpOnly + SameSite cookies (Secure in production) • session-bound CSRF on all API writes • parameterized SQL only • helmet + CSP • server-side validation (express-validator + per-field validation) • rate limits on login, booking, contact, reviews, comments, payments • uploads: MIME allow-list, random filenames, 5 MB cap • output escaped in the UI • CSV export neutralizes formula injection.
In production set `NODE_ENV=production`, serve over HTTPS behind a proxy, and use a strong `SESSION_SECRET`.

## 6. Manual test checklist
1. Home/Rooms/Services/Packages/Gallery/FAQs/Testimonials/Blog/Contact load data from MySQL.
2. Book a room as a guest → note reference → `/check-booking` with reference+email (wrong email must fail).
3. Try the same room/dates again → "already booked". Cancel the booking in admin → dates become bookable again.
4. Submit payment proof as guest → Admin → Payments → Approve → booking shows Paid; Reports → Revenue shows it as received.
5. Admin: CRUD on each module, staff creation with limited modules, login as that staff and confirm other modules are blocked.
6. Reports: filters, CSV, PDF, print. Notifications bell and Activity Logs update after actions.

## 7. Deployment notes
`GET /healthz` returns `{ok:true}` for uptime checks. `server.js` exports the app, and `api/index.js` + `vercel.json` allow a Vercel deploy, but serverless hosts have no persistent disk, so uploads (rooms, gallery, payment proofs) need external storage there. A VPS, Render or Railway deployment is the simpler fit.
# KabanayResort
