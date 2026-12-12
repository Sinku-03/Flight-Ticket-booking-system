# Skyfall | Flight Ticket Booking System

Skyfall is a BCA project rebuilt with HTML, CSS, JavaScript, Node.js and SQLite. It follows a domestic flight booking from a route search to a printable ticket and cancellation. All schedules and payments are simulated. Use fictional passenger details and a unique test password.

[User and admin guide](GUIDE.md) · [Deployment guide](DEPLOYMENT.md)

## Quick start

Install Node.js 24 or later. Skyfall uses built-in Node.js modules and requires no package installation.

```bash
git clone https://github.com/Sinku-03/Flight-Ticket-booking-system.git
cd Flight-Ticket-booking-system
node server.js
```

Already have the project? Run `node server.js` in its folder or double-click `Start.cmd` on Windows. Open [Skyfall](http://127.0.0.1:3000) and keep the terminal open. Press Ctrl+C to stop the server.

## Try a booking

1. Search **Delhi to Mumbai** for tomorrow. All flight times use Indian Standard Time.
2. Select **Book Now** and create a demo account when prompted.
3. Select one seat per passenger, enter fictional details and confirm a simulated payment.
4. Find the PNR under **My Bookings**. Print a ticket or cancel the reservation to release the seats.

## Features

| Area | What you can do |
| --- | --- |
| Search | Compare one-way and round-trip options by fare, airline and departure time. |
| Seating | Book 1–6 passengers in Economy or Business. Choose separate seats for each direction. |
| Checkout | Review the combined fare and simulate UPI or card payment without entering payment credentials. |
| Accounts | Manage a profile, change a password, view personal tickets and print or cancel a group booking. |
| Administration | Manage flights, suspend accounts, review bookings and compare routes, cabin demand and simulated revenue. |

## How it works

The browser sends same-origin JSON requests to a single Node.js server. The server validates the schedule and fare, checks availability, and saves both directions of a round trip in one SQLite transaction. A conflict leaves the whole reservation unsaved.

| File | Purpose |
| --- | --- |
| `index.html`, `style.css`, `script.js` | Search, booking, account and admin interfaces |
| `flights.js` | Initial sample schedule and shared cabin rules |
| `server.js` | HTTP routes, authentication, SQLite setup and booking logic |
| `server.test.js` | Automated checks using an in-memory database |
| `Dockerfile`, `.dockerignore` | Container build and file allowlist |

## Tests

```bash
node server.test.js
```

The suite checks request handling, account permissions, password changes, booking validation, seat conflicts, cancellation and deployment settings. It calls the server handler directly without starting a browser or using your saved accounts. With npm available, `npm start` and `npm test` are equivalent shortcuts.

## Data and limitations

The server creates `accounts.sqlite` on first launch and seeds seven daily departures. It stores profile data, salted password hashes, tickets and schedule changes. Keep this file private. Sessions last up to eight hours and end on restart. Failed password checks are temporarily limited.

Skyfall is a learning project. It does not connect to airlines, issue valid travel documents, send email or collect money. Static hosting only supports browsing the sample schedule. Accounts and reservations need the Node.js server.
