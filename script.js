const form = document.getElementById("flightForm");
const result = document.getElementById("result");
const list = document.getElementById("flights");
const date = document.getElementById("date");

const today = new Date();
today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
date.min = today.toISOString().slice(0, 10);

// Sample departures repeat every day.
const flights = [
    { from: "Delhi", to: "Mumbai", airline: "IndiGo", time: "08:30", fare: 4500 },
    { from: "Delhi", to: "Mumbai", airline: "Air India", time: "16:00", fare: 5200 },
    { from: "Mumbai", to: "Delhi", airline: "Akasa Air", time: "14:20", fare: 4100 },
    { from: "Delhi", to: "Kolkata", airline: "Air India", time: "12:30", fare: 4800 },
    { from: "Kolkata", to: "Delhi", airline: "IndiGo", time: "18:10", fare: 4600 },
    { from: "Mumbai", to: "Bengaluru", airline: "IndiGo", time: "10:45", fare: 3500 },
    { from: "Bengaluru", to: "Mumbai", airline: "Akasa Air", time: "19:20", fare: 3900 }
];

const passengerForm = document.getElementById("passengerForm");
const trip = document.getElementById("trip");
const confirmation = document.getElementById("confirmation");
let selectedFlight;
const seatMap = document.getElementById("seatMap");
const seatStatus = document.getElementById("seatStatus");
const confirmBooking = document.getElementById("confirmBooking");

function flightKey() {
    const { from, to, airline, time } = selectedFlight;
    return [from, to, airline, time, date.value].join("|");
}

function showSeats() {
    if (!selectedFlight) return;
    const previous = passengerForm.elements.seat?.value;
    seatMap.replaceChildren();
    confirmBooking.disabled = true;
    let taken;
    try {
        taken = readBookings().filter(b => b.flight === flightKey()).map(b => b.seat);
    } catch {
        seatStatus.textContent = "Could not load seat availability.";
        return;
    }

    for (let row = 1; row <= 5; row++) {
        for (const letter of "ABCD") {
            const seat = row + letter;
            const label = document.createElement("label");
            const radio = document.createElement("input");
            radio.type = "radio";
            radio.name = "seat";
            radio.value = seat;
            radio.required = true;
            radio.disabled = taken.includes(seat);
            radio.checked = seat === previous && !radio.disabled;
            radio.onchange = () => seatStatus.textContent = "Selected seat " + seat;
            label.append(radio, seat);
            seatMap.append(label);
        }
    }
    const full = taken.length >= 20;
    confirmBooking.disabled = full;
    seatStatus.textContent = full ? "Flight full. Choose another departure." :
        previous && !taken.includes(previous) ? "Selected seat " + previous : "Select one seat.";
}

function clearBooking() {
    passengerForm.reset();
    seatMap.replaceChildren();
    passengerForm.hidden = true;
    selectedFlight = null;
    confirmation.hidden = true;
    confirmation.textContent = "";
}

document.getElementById("cancel").onclick = clearBooking;

form.oninput = function () {
    clearBooking();
    result.textContent = "";
    list.replaceChildren();
};

form.onsubmit = function (event) {
    event.preventDefault();
    clearBooking();
    list.replaceChildren();

    const from = document.getElementById("from").value.trim().toLowerCase();
    const to = document.getElementById("to").value.trim().toLowerCase();

    if (!from || !to || from === to) {
        result.textContent = "Enter two different cities.";
        return;
    }

    const matches = flights.filter(function (flight) {
        return flight.from.toLowerCase() === from &&
            flight.to.toLowerCase() === to &&
            new Date(date.value + "T" + flight.time) > new Date();
    });

    if (matches.length === 0) {
        result.textContent = "No flights found. Try Delhi to Mumbai for tomorrow.";
        return;
    }

    result.textContent = matches[0].from + " to " + matches[0].to + " · " + date.value + " (demo)";
    for (const flight of matches) {
        const item = document.createElement("li");
        item.textContent = flight.airline + " · " + flight.time + " · ₹" + flight.fare.toLocaleString("en-IN");
        const button = document.createElement("button");
        button.textContent = "Book Now";
        button.onclick = function () {
            clearBooking();
            selectedFlight = flight;
            trip.textContent = flight.from + " to " + flight.to + " on " + date.value +
                " | " + flight.airline + " at " + flight.time + " | ₹" + flight.fare.toLocaleString("en-IN");
            passengerForm.hidden = false;
            showSeats();
            seatMap.querySelector("input:enabled")?.focus();
        };
        item.append(button);
        list.append(item);
    }
};

passengerForm.onsubmit = function (event) {
    event.preventDefault();
    if (!selectedFlight) return;

    const name = document.getElementById("passenger").value.trim();
    const departed = new Date(date.value + "T" + selectedFlight.time) <= new Date();
    const seat = passengerForm.elements.seat?.value;
    if (!seat) return;
    const summary = trip.textContent + " | Seat " + seat;
    const pnr = departed ? null : saveBooking(name, summary, seat);
    if (!departed && !pnr) {
        confirmation.hidden = false;
        confirmation.textContent = "Could not save this booking. Check browser storage and try again.";
        return;
    }
    clearBooking();
    confirmation.hidden = false;
    confirmation.textContent = departed
        ? "This flight has departed. Please search again."
        : "Demo booking confirmed for " + name + ". PNR " + pnr + " | " + summary;
    confirmation.scrollIntoView({ block: "nearest" });
};

const storageKey = "flightDemo.bookings";
const bookingsList = document.getElementById("bookings");
const bookingStatus = document.getElementById("bookingStatus");

function newPNR(bookings) {
    let pnr;
    do {
        pnr = crypto.randomUUID().slice(0, 8).toUpperCase();
    } while (bookings.some(b => b.pnr === pnr));
    return pnr;
}

function readBookings() {
    const bookings = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    if (!Array.isArray(bookings) || !bookings.every(b => b &&
        typeof b.id === "string" && typeof b.name === "string" && typeof b.trip === "string")) {
        throw new Error("Invalid booking data");
    }
    // Assign references once to bookings created before PNR support.
    if (bookings.some(b => !b.pnr)) {
        for (const booking of bookings) {
            if (!booking.pnr) booking.pnr = newPNR(bookings);
        }
        localStorage.setItem(storageKey, JSON.stringify(bookings));
    }
    return bookings;
}

function saveBooking(name, trip, seat) {
    let pnr;
    try {
        const bookings = readBookings();
        const flight = flightKey();
        if (bookings.some(b => b.flight === flight && b.seat === seat)) {
            showSeats();
            return false;
        }
        pnr = newPNR(bookings);
        bookings.unshift({ id: crypto.randomUUID(), pnr, name, trip, flight, seat });
        localStorage.setItem(storageKey, JSON.stringify(bookings));
    } catch {
        return false;
    }
    showBookings();
    return pnr;
}

function cancelBooking(booking) {
    if (!confirm("Cancel the booking for " + booking.name + "?")) return;
    try {
        const remaining = readBookings().filter(b => b.id !== booking.id);
        localStorage.setItem(storageKey, JSON.stringify(remaining));
    } catch {
        bookingStatus.textContent = "Could not cancel this booking. Check browser storage.";
        return;
    }
    confirmation.hidden = true;
    showBookings();
}

function showBookings() {
    showSeats();
    bookingsList.replaceChildren();
    let bookings;
    try {
        bookings = readBookings();
    } catch {
        bookingStatus.textContent = "Could not load saved bookings.";
        return;
    }
    bookingStatus.textContent = bookings.length ? "" : "No bookings yet.";
    for (const booking of bookings) {
        const item = document.createElement("li");
        const name = document.createElement("strong");
        name.textContent = booking.name;
        const reference = document.createElement("strong");
        reference.textContent = "PNR " + booking.pnr;
        reference.className = "pnr";
        const printButton = document.createElement("button");
        printButton.textContent = "Print ticket";
        printButton.className = "printTicket";
        printButton.onclick = function () {
            item.classList.add("printing");
            window.print();
        };
        const button = document.createElement("button");
        button.textContent = "Cancel booking";
        button.onclick = () => cancelBooking(booking);
        item.append(reference, name, booking.trip, printButton, button);
        bookingsList.append(item);
    }
}

window.addEventListener("afterprint", function () {
    document.querySelector("#bookings .printing")?.classList.remove("printing");
});
window.addEventListener("storage", showBookings);
showBookings();
