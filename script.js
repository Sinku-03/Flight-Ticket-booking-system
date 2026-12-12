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

const count = document.getElementById("count");
const names = document.getElementById("names");
const fare = document.getElementById("fare");
let seats = [];

function updatePassengers() {
    const size = Number(count.value);
    const oldNames = Array.from(names.querySelectorAll("input"), input => input.value);
    names.replaceChildren();
    seats.length = size;
    const price = selectedFlight.fare;
    fare.textContent = size + " × ₹" + price.toLocaleString("en-IN") +
        " | Total ₹" + (size * price).toLocaleString("en-IN");

    for (let i = 0; i < size; i++) {
        const label = document.createElement("label");
        const input = document.createElement("input");
        input.value = oldNames[i] || "";
        input.required = true;
        input.maxLength = 80;
        input.pattern = ".*\\S.*";
        label.append(document.createElement("span"), input);
        names.append(label);
    }
    showSeats();
}

count.onchange = updatePassengers;

function occupiedSeats(bookings) {
    return bookings.filter(b => b.flight === flightKey())
        .flatMap(b => b.seats || [b.seat]);
}

function showSeats() {
    if (!selectedFlight) return;
    seatMap.replaceChildren();
    confirmBooking.disabled = true;
    let taken;
    try {
        taken = occupiedSeats(readBookings());
    } catch {
        seatStatus.textContent = "Could not load seat availability.";
        return;
    }

    seats.forEach((seat, i) => {
        if (taken.includes(seat)) seats[i] = null;
    });

    function updateLabels() {
        names.querySelectorAll("span").forEach((label, i) => {
            label.textContent = "Passenger " + (i + 1) + " · " +
                (seats[i] ? "Seat " + seats[i] : "Choose seat");
        });
        const next = seats.findIndex(seat => !seat);
        confirmBooking.disabled = next !== -1;
        if (20 - taken.length < seats.length) {
            seatStatus.textContent = "Too few seats. Reduce the group size or choose another flight.";
        } else {
            seatStatus.textContent = next === -1 ? "All seats selected." :
                "Select a seat for passenger " + (next + 1) + ".";
        }
    }

    for (let row = 1; row <= 5; row++) {
        for (const letter of "ABCD") {
            const seat = row + letter;
            const label = document.createElement("label");
            const box = document.createElement("input");
            box.type = "checkbox";
            box.disabled = taken.includes(seat);
            box.checked = seats.includes(seat);
            box.onchange = function () {
                const index = seats.findIndex(value => !value);
                if (!box.checked) {
                    seats[seats.indexOf(seat)] = null;
                } else if (index !== -1) {
                    seats[index] = seat;
                } else {
                    box.checked = false;
                    seatStatus.textContent = "Deselect a seat first to change it.";
                    return;
                }
                updateLabels();
            };
            label.append(box, seat);
            seatMap.append(label);
        }
    }
    updateLabels();
}

function clearBooking() {
    passengerForm.reset();
    names.replaceChildren();
    seats = [];
    seatMap.replaceChildren();
    passengerForm.hidden = true;
    selectedFlight = null;
    confirmation.hidden = true;
    confirmation.textContent = "";
}

document.getElementById("cancel").onclick = clearBooking;

const filters = document.getElementById("filters");
const airlineFilter = document.getElementById("airlineFilter");
const maxFare = document.getElementById("maxFare");
const timeFilter = document.getElementById("timeFilter");
const sort = document.getElementById("sort");
let searchResults = [];

function resetFilters() {
    airlineFilter.value = "";
    maxFare.value = "";
    timeFilter.value = "";
    sort.value = "early";
    displayFlights();
}

filters.oninput = displayFlights;
document.getElementById("resetFilters").onclick = resetFilters;

form.oninput = function () {
    clearBooking();
    filters.hidden = true;
    result.textContent = "";
    list.replaceChildren();
};

form.onsubmit = function (event) {
    event.preventDefault();
    clearBooking();
    filters.hidden = true;
    list.replaceChildren();

    const from = document.getElementById("from").value.trim().toLowerCase();
    const to = document.getElementById("to").value.trim().toLowerCase();

    if (!from || !to || from === to) {
        result.textContent = "Enter two different cities.";
        return;
    }

    searchResults = flights.filter(function (flight) {
        return flight.from.toLowerCase() === from &&
            flight.to.toLowerCase() === to &&
            new Date(date.value + "T" + flight.time) > new Date();
    });

    if (searchResults.length === 0) {
        result.textContent = "No flights found. Try Delhi to Mumbai for tomorrow.";
        return;
    }

    airlineFilter.replaceChildren(new Option("All airlines", ""));
    for (const airline of new Set(searchResults.map(flight => flight.airline))) {
        airlineFilter.add(new Option(airline, airline));
    }
    filters.hidden = false;
    resetFilters();
};

function displayFlights() {
    list.replaceChildren();
    if (!maxFare.validity.valid) {
        result.textContent = "Enter a whole number of rupees, zero or more.";
        return;
    }
    const matches = searchResults.filter(function (flight) {
        const period = flight.time < "12:00" ? "morning" :
            flight.time < "18:00" ? "afternoon" : "evening";
        return (!airlineFilter.value || flight.airline === airlineFilter.value) &&
            (!timeFilter.value || period === timeFilter.value) &&
            (!maxFare.value || flight.fare <= Number(maxFare.value));
    });

    matches.sort(function (a, b) {
        if (sort.value === "low") return a.fare - b.fare;
        if (sort.value === "high") return b.fare - a.fare;
        if (sort.value === "late") return b.time.localeCompare(a.time);
        return a.time.localeCompare(b.time);
    });

    if (!matches.length) {
        result.textContent = "No flights match these filters. Try Reset.";
        return;
    }
    result.textContent = matches[0].from + " to " + matches[0].to + " · " + date.value +
        " · Showing " + matches.length + " of " + searchResults.length + " demo flights";
    for (const flight of matches) {
        const item = document.createElement("li");
        const airline = document.createElement("strong");
        airline.textContent = flight.airline;
        const departure = document.createElement("span");
        departure.textContent = "Departs " + flight.time;
        const price = document.createElement("strong");
        price.textContent = "₹" + flight.fare.toLocaleString("en-IN") + " / person";
        item.append(airline, departure, price);
        const button = document.createElement("button");
        button.textContent = "Book Now";
        button.onclick = function () {
            clearBooking();
            selectedFlight = flight;
            trip.textContent = flight.from + " to " + flight.to + " on " + date.value +
                " | " + flight.airline + " at " + flight.time;
            passengerForm.hidden = false;
            updatePassengers();
            count.focus();
        };
        item.append(button);
        list.append(item);
    }
}

const checkout = document.getElementById("checkout");
const paymentForm = document.getElementById("paymentForm");
const paymentNames = document.getElementById("paymentNames");
const method = document.getElementById("method");

document.getElementById("back").onclick = () => checkout.close();

passengerForm.onsubmit = function (event) {
    event.preventDefault();
    if (!selectedFlight) return;

    const passengers = Array.from(names.querySelectorAll("input"), input => input.value.trim());
    if (seats.filter(Boolean).length !== passengers.length || passengers.includes("")) return;
    confirmation.hidden = true;
    paymentForm.reset();
    paymentNames.textContent = passengers.map((person, i) => person + " (Seat " + seats[i] + ")").join(", ");
    document.getElementById("paymentTrip").textContent = trip.textContent;
    document.getElementById("paymentFare").textContent = fare.textContent;
    checkout.showModal();
};

paymentForm.onsubmit = function (event) {
    event.preventDefault();
    if (!checkout.open || !selectedFlight || !method.value) return;
    checkout.close();
    const name = paymentNames.textContent;
    const departed = new Date(date.value + "T" + selectedFlight.time) <= new Date();
    const summary = trip.textContent + " | " + fare.textContent + " | Demo payment via " + method.value;
    const pnr = departed ? null : saveBooking(name, summary, seats);
    if (!departed && !pnr) {
        confirmation.hidden = false;
        confirmation.textContent = "Could not save. Check seat availability and browser storage, then try again.";
        return;
    }
    clearBooking();
    confirmation.hidden = false;
    confirmation.textContent = departed
        ? "This flight has departed. Please search again."
        : "Demo payment successful. Booking confirmed for " + name + ". PNR " + pnr + " | " + summary;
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

function saveBooking(name, trip, seats) {
    let pnr;
    try {
        const bookings = readBookings();
        const flight = flightKey();
        const taken = occupiedSeats(bookings);
        if (seats.some(seat => taken.includes(seat))) {
            showSeats();
            return false;
        }
        pnr = newPNR(bookings);
        bookings.unshift({ id: crypto.randomUUID(), pnr, name, trip, flight, seats });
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
window.addEventListener("storage", function (event) {
    if (event.key !== storageKey && event.key !== null) return;
    if (checkout.open) {
        checkout.close();
        confirmation.hidden = false;
        confirmation.textContent = "Saved bookings changed. Review your seats before continuing.";
    }
    showBookings();
});
showBookings();
