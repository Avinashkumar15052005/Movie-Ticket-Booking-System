# Movie Ticket Booking System (MTBS)

A responsive, zero-build static web application implementing the **Movie Ticket Booking System (MTBS) SRS v1.0** (TMSL), ready to deploy directly to **GitHub Pages** with zero backend setup.

## Features Implemented (SRS 3.2.1 – 3.2.13)

### Customer Features
- **User Registration & Login (3.2.1):** Validated sign-up, salted SHA-256 password hashing (never plain text), and automatic 30-minute inactivity session expiry.
- **Movie Search & Browse (3.2.2):** Login-free browsing and filtering by movie title, language, and genre.
- **Theatre & Show Timings (3.2.3):** Date-wise & theatre-wise showtimes in IST (`₹`), automatically hiding shows that have already started and displaying live available seat counts.
- **Graphical Seat Selection & 10-Min Hold (3.2.4):** Interactive cinema seat layout (Available / Selected / Held / Booked), Executive & Classic categories, max 6 seats per booking, and live 10-minute seat lock countdown.
- **Booking & Discount Coupons (3.2.5 – 3.2.6):** Transactional double-booking prevention, coupon validation (`WELCOME50`, `MOVIE20`, `STUDENT100`, plus `EXPIRED10` for testing), and transparent ₹0 convenience fee pricing.
- **6 Payment Methods & Safe Retry (3.2.7):** Supports Cash at Theatre Counter, UPI, Debit Card, Credit Card (card details never stored), Net Banking, and Mobile Wallet. Includes gateway failure simulation for testing safe payment retry without re-selecting seats, and 60-minute pre-show auto-cancellation for unpaid counter bookings.
- **QR Code E-Ticket & Email Outbox (3.2.8):** Generates a scannable SVG QR code for confirmed bookings, printable/downloadable `.html` e-ticket, and a simulated SMTP Email Outbox.
- **Booking History & Cancellation/Refund (3.2.9 – 3.2.10):** Newest-first booking history and full refund cancellation up to 2 hours before showtime.

### Administrator & Counter Staff Features
- **Protected Admin Portal (3.2.11):** Role-based login (`admin` / `admin123`, `counter` / `admin123`).
- **Master Data Management (3.2.12):** Add/edit/delete Movies, Theatres, Screens (dynamic seat grid generator), Shows (with screen time-overlap clash detection), and Coupons — with deletion protection if bookings exist.
- **Booking Monitoring, Counter Cash Confirmation & Reports (3.2.13):** Search/filter bookings, confirm cash received at counter (with 60-min expiry guard) to generate QR e-tickets, revenue breakdown by movie & date, and downloadable system logs.

## Demo Accounts

| Role | Login | Password |
| :--- | :--- | :--- |
| Customer 1 | `customer@mtbs.in` | `demo123` |
| Customer 2 | `riya@mtbs.in` | `movie123` |
| Administrator | `admin` | `admin123` |
| Counter Staff | `counter` | `admin123` |

## Deploy on GitHub Pages (2 Easy Ways)

Because this app uses pure HTML5, CSS3, and ES modules with `localStorage` persistence (mirroring the 11 SRS tables) and a self-hosted QR generator (`js/vendor/qrcode.mjs`), **no build step is required**:

### Option A — Deploy from Branch (Fastest)
1. Push this folder to a GitHub repository (branch `main`).
2. Open **Repository → Settings → Pages**.
3. Under **Build and deployment → Source**, choose **Deploy from a branch**.
4. Select **`main`** and **`/ (root)`**, then click **Save**.
5. Your site goes live at `https://<your-username>.github.io/<repo-name>/`.

### Option B — Deploy via GitHub Actions
- A workflow file is already included at `.github/workflows/deploy.yml`. Select **Source → GitHub Actions** in **Settings → Pages** and push to `main`.

## Local Development & Automated Tests

```bash
# Run SRS automated test suite (Node 20+ / 24)
npm test

# Serve locally
npx serve .
# or: python3 -m http.server 8080
```
