# Flight Ticket Booking System

I'm rebuilding my BCA project using HTML, CSS and JavaScript. You can search sample flights, compare fares and book for one to six passengers.

## How to run

Download and extract the repository ZIP or clone the repository. Open `index.html` in a browser. No installation or server is required.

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

## My Bookings

Each departure has 20 seats. White seats are available, blue marks your selection and grey seats are booked. Refresh the page in the same browser to see saved trips under **My Bookings**. Choose **Cancel booking** and confirm to release the seat. Older bookings without a seat remain visible.

Each booking gets an eight-character demo booking reference (PNR), including older bookings. Under **My Bookings**, click **Print ticket** on the trip you want. Select a printer or **Save as PDF** in the browser print dialog.

The demo stores the PNR, passenger name and trip details in browser localStorage. Anyone using the same browser profile can see them. Clearing site data removes the bookings. The demo does not store email addresses, send emails or reserve real tickets.

The sample routes run in both directions between Delhi and Mumbai, Delhi and Kolkata, and Mumbai and Bengaluru. The schedule repeats daily and hides departures that have already passed according to your device clock.
