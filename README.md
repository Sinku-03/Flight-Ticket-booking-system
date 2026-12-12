# Flight Ticket Booking System

I'm rebuilding my BCA project using HTML, CSS and JavaScript. You can search sample flights, compare fares and book for one to six passengers.

## How to run

1. Install Node.js 24 or later. No npm packages are needed.
2. In the project folder, run `node server.js` or double-click `Start.cmd` on Windows. Keep the terminal open.
3. Open [Skyfall](http://127.0.0.1:3000). Opening `index.html` directly or using GitHub Pages only supports browsing flights.
4. Choose **Sign in / Register** and then **Create an account**. Use a fictional email and a unique demo password of at least eight characters. Registration signs you in.
5. Choose **Log out** to end the session. Sign back in with the same email to see your bookings. Sessions expire after eight hours or when the server restarts.

## My Profile

After signing in, open **My Profile** to save or clear your optional name, phone number and home city. Use fictional details. Your sign-in email stays unchanged. The local SQLite database stores these fields, and changing them leaves previous tickets as booked.

Under **Change password**, enter your current password and the new password twice. The new password must be different and contain 8–128 characters. Other sessions end after the update. This browser stays signed in.

## Try a search

1. Enter **Delhi** in **From** and **Mumbai** in **To**.
2. Select tomorrow as the departure date.
3. Click **Search flights** to see two sample departures and their fares in rupees.
   Filter by airline, maximum fare per person or departure time. Sort by fare or departure time. **Reset** restores all results for the route and date.
4. Click **Book Now** and choose the passenger count to see the total fare.
5. Select seats in passenger order. To change a seat, deselect it and choose another. Check the seat beside each passenger before confirming.
6. Enter a fictional name for each passenger and one contact email. Click **Continue to payment**.
7. Review the seats and total. Choose UPI, debit card or credit card and click **Confirm demo payment** to save the booking. **Back to passengers** lets you edit the details first.

The payment is simulated. Only the method label is included in the trip summary. No payment credentials are requested and no money changes hands.

The group shares one PNR and one printable ticket. Cancelling the booking releases every seat in the group.

## Choose a cabin

Choose **Economy** or **Business** before searching. The same cabin applies to every passenger and both directions. Search filters, checkout and printed tickets use the selected fare.

| Cabin | Seats per departure | Fare per person |
| --- | --- | --- |
| Economy | 20 seats, rows 1–5, A–D | Base fare |
| Business | 8 seats, rows 6–9, A and D | Twice the base fare |

Admins set the Economy fare. Business fares update automatically. Existing bookings keep their seats and original totals.

## Try a round trip

Select **Round trip**, enter Delhi to Mumbai, and choose tomorrow for departure and the following day for return. Search results pair each outbound flight with a return that departs after arrival, including overnight flights. The airline and departure filters apply to the outbound flight. Price sorting and the maximum fare use the combined price per passenger.

With the original sample fares, the 08:30 IndiGo flight and the 14:20 Akasa Air return cost ₹4,500 + ₹4,100 = ₹8,600 per passenger. Choose one seat for each passenger on each flight. Both directions share one demo payment, one PNR and one printable ticket. Cancelling that PNR releases both sets of seats.

## My Bookings

White seats are available, blue marks your selection and grey seats are booked. Seats are shared across users. Regular users can view and cancel their own bookings. An assigned admin can review and cancel any booking.

Each booking gets a demo PNR. Click **Print ticket** to print or save as PDF. Choose **Cancel booking** to release all seats on that ticket.

## Optional admin dashboard

All new accounts are regular users. The project owner can assign one admin from the project terminal. To keep the first two accounts as regular users, register a separate third account. If its database ID is 3, run the following command in a second terminal.

```bash
node server.js admin 3
```

The number is the existing account ID. Assigning a different ID replaces the previous admin. Refresh the page while signed in to the chosen account and select **Admin** in the navigation bar.

- Open **Flight schedule → Add flight**. Enter both cities, airline, departure and arrival times, and a whole-rupee fare per passenger. Earlier arrival times indicate next-day arrival.
- **Edit** changes the daily schedule. For flights with bookings, **Edit fare** changes the price for future purchases only. Existing tickets retain their original totals.
- **Delete** removes a departure with no bookings. **Pause** stops new bookings across all dates while keeping existing tickets. Use **Resume** to restore availability.
- Suspend or reactivate regular accounts. Suspension ends their sessions and preserves their tickets.
- Review all bookings and cancel a group reservation to release its seats.

### Booking analytics

The admin dashboard counts saved bookings, passengers and round trips. Simulated revenue uses each booking’s original total, even after a fare change. Cancellation removes the booking from all metrics. Older tickets with unreadable totals are flagged and excluded from revenue.

Rank the top five routes by seats booked or bookings. A round trip counts once in each direction on the route chart and once overall. The other charts show passengers by cabin and bookings by trip type. Refresh the dashboard to see bookings made in another browser.

## Run the tests

From the project directory, run `node server.test.js` with Node.js 24. The tests use in-memory SQLite and call the HTTP handler directly. You can leave the website running. Your saved accounts and tickets are separate from the test data.

The suite checks request validation, account permissions, invalid bookings, round-trip seat conflicts and cancellation, password changes and temporary limits on failed password checks. It does not launch a browser.

## Local security settings

After five failed checks for the same email in one minute, sign-in pauses until that minute ends. Current-password checks for profile changes use a separate limit. These counters and the eight-hour sessions are held in memory and reset when the server restarts.

The server accepts JSON requests up to 8 KiB. This project is intended for local use with fictional data.

## Local data

The Node.js server stores account emails, salted password hashes and demo tickets in `accounts.sqlite`. Git ignores this database. Use fictional data only. Previous browser-only bookings remain in the original browser storage and are separate from account bookings.

The server creates the SQLite flight schedule on first startup using the seven sample departures in `flights.js`. Later starts keep admin changes, including deletions. Opening the HTML file without Node.js only shows the original samples. This is a local learning project with no real airline reservations or payments.
