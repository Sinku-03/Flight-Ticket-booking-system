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

function clearBooking() {
    passengerForm.reset();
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
            document.getElementById("passenger").focus();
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
    if (!departed && !saveBooking(name, trip.textContent)) {
        confirmation.hidden = false;
        confirmation.textContent = "Could not save this booking. Check browser storage and try again.";
        return;
    }
    clearBooking();
    confirmation.hidden = false;
    confirmation.textContent = departed
        ? "This flight has departed. Please search again."
        : "Demo booking confirmed for " + name + ". " + trip.textContent;
    confirmation.scrollIntoView({ block: "nearest" });
};

const storageKey = "flightDemo.bookings";
const bookingsList = document.getElementById("bookings");
const bookingStatus = document.getElementById("bookingStatus");

function readBookings() {
    const bookings = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    if (!Array.isArray(bookings) || !bookings.every(b => b &&
        typeof b.id === "string" && typeof b.name === "string" && typeof b.trip === "string")) {
        throw new Error("Invalid booking data");
    }
    return bookings;
}

function saveBooking(name, trip) {
    try {
        const bookings = readBookings();
        bookings.unshift({ id: crypto.randomUUID(), name, trip });
        localStorage.setItem(storageKey, JSON.stringify(bookings));
    } catch {
        return false;
    }
    showBookings();
    return true;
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
        const button = document.createElement("button");
        button.textContent = "Cancel booking";
        button.onclick = () => cancelBooking(booking);
        item.append(name, booking.trip, button);
        bookingsList.append(item);
    }
}

window.addEventListener("storage", showBookings);
showBookings();
