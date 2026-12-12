const form = document.getElementById("flightForm");
const result = document.getElementById("result");
const list = document.getElementById("flights");
let flights = sampleFlights;

function times(flight) {
    return flight.time + " – " + flight.arrival + (flight.arrival < flight.time ? " (+1 day)" : "");
}
const date = document.getElementById("date");

// The domestic timetable uses Indian Standard Time on every device.
const today = new Date(Date.now() + 330 * 60_000);
date.min = today.toISOString().slice(0, 10);

const passengerForm = document.getElementById("passengerForm");
const trip = document.getElementById("trip");
const confirmation = document.getElementById("confirmation");
let selectedFlight;
const seatMap = document.getElementById("seatMap");
const seatStatus = document.getElementById("seatStatus");
const confirmBooking = document.getElementById("confirmBooking");

const roundTrip = document.getElementById("roundTrip");
const cabin = document.getElementById("cabin");
const returnDate = document.getElementById("returnDate");
const returnSection = document.getElementById("returnSection");
const returnMap = document.getElementById("returnMap");
const returnStatus = document.getElementById("returnStatus");
let returnSeats = [];

function syncDates() {
    document.getElementById("returnField").hidden = !roundTrip.checked;
    returnDate.disabled = !roundTrip.checked;
    returnDate.required = roundTrip.checked;
    returnDate.min = date.value || date.min;
}
syncDates();

function seatText(i) {
    const out = seats[i] || "choose seat";
    return selectedFlight.inbound ? "Outbound " + out + " / Return " +
        (returnSeats[i] || "choose seat") : "Seat " + out;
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
    returnSeats.length = selectedFlight.inbound ? size : 0;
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
        input.title = "Enter a passenger name, not just spaces.";
        label.append(document.createElement("span"), input);
        names.append(label);
    }
    showSeats();
}

count.onchange = updatePassengers;

function showSeats() {
    if (!selectedFlight) return;
    drawSeats(selectedFlight, date.value, seats, seatMap, seatStatus);
    returnSection.hidden = !selectedFlight.inbound;
    if (selectedFlight.inbound) {
        drawSeats(selectedFlight.inbound, returnDate.value, returnSeats, returnMap, returnStatus);
    }
}

function drawSeats(flight, day, seats, seatMap, seatStatus) {
    seatMap.replaceChildren();
    const key = [flight.from, flight.to, flight.airline, flight.time, day].join("|");
    const layout = cabins[selectedFlight.cabin].seats;
    seatMap.dataset.cabin = selectedFlight.cabin;
    const taken = state.occupied.filter(b => b.flight === key).flatMap(b => b.seats)
        .filter(seat => layout.includes(seat));

    seats.forEach((seat, i) => {
        if (taken.includes(seat)) seats[i] = null;
    });

    function updateLabels() {
        names.querySelectorAll("span").forEach((label, i) => {
            label.textContent = "Passenger " + (i + 1) + " · " + seatText(i);
        });
        const next = seats.findIndex(seat => !seat);
        confirmBooking.disabled = !allSeatsSelected();
        if (layout.length - taken.length < seats.length) {
            seatStatus.textContent = "Too few seats. Reduce the group size or choose another flight.";
        } else {
            seatStatus.textContent = next === -1 ? "All seats selected." :
                "Select a seat for passenger " + (next + 1) + ".";
        }
    }

    for (const seat of layout) {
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
    updateLabels();
}

function allSeatsSelected() {
    const size = Number(count.value);
    return seats.filter(Boolean).length === size &&
        (!selectedFlight.inbound || returnSeats.filter(Boolean).length === size);
}

function clearBooking() {
    returnSeats = [];
    returnMap.replaceChildren();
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
    syncDates();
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
        return !state.paused.includes(flight.id) && flight.from.toLowerCase() === from &&
            flight.to.toLowerCase() === to &&
            new Date(date.value + "T" + flight.time + "+05:30") > new Date();
    });

    if (roundTrip.checked) {
        const returns = flights.filter(f => !state.paused.includes(f.id) &&
            f.from.toLowerCase() === to && f.to.toLowerCase() === from);
        searchResults = searchResults.flatMap(out => {
            const landing = new Date(date.value + "T" + out.arrival + "+05:30");
            if (out.arrival < out.time) landing.setUTCDate(landing.getUTCDate() + 1);
            return returns.filter(back => new Date(returnDate.value + "T" + back.time + "+05:30") > landing)
                .map(inbound => ({ ...out, inbound, fare: out.fare + inbound.fare }));
        });
    }
    if (roundTrip.checked && !searchResults.length) {
        result.textContent = "No matching round trips. Try a later return date or another route.";
        return;
    }
    if (searchResults.length === 0) {
        result.textContent = "No flights found. Try another route or departure date.";
        return;
    }

    searchResults = searchResults.map(flight => ({
        ...flight, cabin: cabin.value, fare: flight.fare * cabins[cabin.value].multiplier
    }));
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
        (roundTrip.checked ? " · Return " + returnDate.value : "") +
        " · " + matches[0].cabin + " · Showing " + matches.length + " of " + searchResults.length + " options";
    for (const flight of matches) {
        const item = document.createElement("li");
        const airline = document.createElement("strong");
        airline.textContent = flight.airline;
        const departure = document.createElement("span");
        departure.textContent = times(flight);
        const price = document.createElement("strong");
        price.textContent = "₹" + flight.fare.toLocaleString("en-IN") + " / person";
        if (flight.inbound) {
            airline.textContent = "Outbound · " + flight.airline + " " + times(flight);
            departure.textContent = "Return · " + flight.inbound.airline + " " + times(flight.inbound);
            price.textContent += " round trip";
        }
        item.append(airline, departure, price);
        const button = document.createElement("button");
        button.textContent = "Book Now";
        button.onclick = function () {
            if (!state.email) return openAuth(button.onclick);
            clearBooking();
            selectedFlight = flight;
            trip.textContent = flight.cabin + " | " + flight.from + " to " + flight.to + " on " + date.value +
                " | " + flight.airline + " " + times(flight);
            if (flight.inbound) {
                trip.textContent += " | Return on " + returnDate.value + " · " +
                    flight.inbound.airline + " " + times(flight.inbound);
            }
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
    if (!allSeatsSelected() || passengers.includes("")) return;
    confirmation.hidden = true;
    paymentForm.reset();
    paymentNames.textContent = passengers.map((person, i) => person + " (" + seatText(i) + ")").join(", ");
    document.getElementById("paymentTrip").textContent = trip.textContent;
    document.getElementById("paymentFare").textContent = fare.textContent;
    checkout.showModal();
};

const bookingsList = document.getElementById("bookings");
const bookingStatus = document.getElementById("bookingStatus");
const account = document.getElementById("account");
const auth = document.getElementById("auth");
const authForm = document.getElementById("authForm");
const authError = document.getElementById("authError");
const password = document.getElementById("password");
const switchAuth = document.getElementById("switchAuth");
const submitAuth = document.getElementById("submitAuth");
let state = { email: null, bookings: [], occupied: [], paused: [] };
let registering = false;
let resumeBooking = null;

async function request(action, data = {}) {
    let response;
    try {
        response = await fetch("/" + action, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ account: state.email, ...data })
        });
    } catch {
        throw new Error("Could not reach the booking server. Check your connection and try again.");
    }
    if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error("The booking API is unavailable. Check that the Node.js server is running.");
    }
    let result;
    try {
        result = await response.json();
    } catch {
        throw new Error("Could not read the server response. Refresh the page and try again.");
    }
    if (response.status === 401) {
        sessionStorage.setItem("sessionNotice", "Your session changed. Please sign in again.");
        location.reload();
        throw new Error("Please sign in again.");
    }
    if (!response.ok) throw new Error(result.error);
    if (state.email !== result.email) {
        if (profileDialog.open) profileDialog.close();
        if (checkout.open) checkout.close();
        clearBooking();
    }
    const scheduleChanged = state.paused.join() !== result.paused.join() ||
        JSON.stringify(flights) !== JSON.stringify(result.flights);
    state = result;
    profileButton.hidden = !state.email;
    flights = result.flights;
    if (scheduleChanged) {
        const cities = new Set(flights.flatMap(f => [f.from, f.to]));
        document.getElementById("cities").replaceChildren(...Array.from(cities, city => new Option(city, city)));
        if (searchResults.length && !filters.hidden) {
            if (checkout.open) checkout.close();
            form.requestSubmit();
        }
    }
    showBookings();
    showDashboard();
    return result;
}

const profileButton = document.getElementById("profileButton");
const profileDialog = document.getElementById("profileDialog");
const profileForm = document.getElementById("profileForm");
const passwordForm = document.getElementById("passwordForm");
const profileMessage = document.getElementById("profileMessage");
const passwordMessage = document.getElementById("passwordMessage");

profileButton.onclick = function () {
    if (!state.email) return;
    document.getElementById("profileEmail").textContent = state.email;
    document.getElementById("fullName").value = state.profile.name;
    document.getElementById("phone").value = state.profile.phone;
    document.getElementById("homeCity").value = state.profile.city;
    document.getElementById("passwordPanel").open = false;
    profileMessage.textContent = "";
    passwordMessage.textContent = "";
    profileDialog.showModal();
};

document.getElementById("closeProfile").onclick = () => profileDialog.close();
profileDialog.onclose = function () {
    profileForm.reset();
    passwordForm.reset();
    document.getElementById("profileEmail").textContent = "";
};

profileForm.onsubmit = async function (event) {
    event.preventDefault();
    const button = profileForm.querySelector("button");
    button.disabled = true;
    try {
        await request("profile", {
            name: document.getElementById("fullName").value,
            phone: document.getElementById("phone").value,
            city: document.getElementById("homeCity").value
        });
        profileMessage.textContent = "Profile saved.";
    } catch (error) {
        profileMessage.textContent = error.message;
    } finally {
        button.disabled = false;
    }
};

passwordForm.onsubmit = async function (event) {
    event.preventDefault();
    const newPassword = document.getElementById("newPassword").value;
    if (newPassword !== document.getElementById("repeatPassword").value) {
        passwordMessage.textContent = "The new passwords do not match.";
        return;
    }
    const button = passwordForm.querySelector("button");
    button.disabled = true;
    try {
        await request("password", {
            currentPassword: document.getElementById("currentPassword").value,
            newPassword
        });
        passwordForm.reset();
        passwordMessage.textContent = "Password updated. Other sessions have ended.";
    } catch (error) {
        passwordMessage.textContent = error.message;
    } finally {
        button.disabled = false;
    }
};

function authMode(register) {
    registering = register;
    authError.textContent = "";
    password.value = "";
    password.autocomplete = register ? "new-password" : "current-password";
    submitAuth.textContent = register ? "Register" : "Sign in";
    document.getElementById("authTitle").textContent = submitAuth.textContent;
    switchAuth.textContent = register ? "Already registered? Sign in" : "Create an account";
}

function openAuth(resume) {
    if (location.protocol === "file:") {
        alert("Run Start.cmd and open http://127.0.0.1:3000 to use accounts.");
        return;
    }
    resumeBooking = resume;
    authMode(false);
    auth.showModal();
}

switchAuth.onclick = () => authMode(!registering);
document.getElementById("closeAuth").onclick = () => auth.close();
auth.onclose = () => authForm.reset();
authForm.onsubmit = async function (event) {
    event.preventDefault();
    submitAuth.disabled = true;
    try {
        await request(registering ? "register" : "login", {
            email: document.getElementById("accountEmail").value,
            password: password.value
        });
        auth.close();
        if (resumeBooking) resumeBooking();
    } catch (error) {
        authError.textContent = error.message;
    } finally {
        submitAuth.disabled = false;
    }
};

account.onclick = async function () {
    if (!state.email) return openAuth(null);
    try {
        await request("logout");
        location.reload();
    } catch (error) {
        alert(error.message);
    }
};

paymentForm.onsubmit = async function (event) {
    event.preventDefault();
    if (!checkout.open || !selectedFlight || !method.value) return;
    checkout.close();
    confirmBooking.disabled = true;
    try {
        const result = await request("book", {
            id: selectedFlight.id,
            cabin: selectedFlight.cabin,
            revision: selectedFlight.revision,
            date: date.value,
            passengers: Array.from(names.querySelectorAll("input"), el => el.value.trim()),
            seats,
            inbound: selectedFlight.inbound ? {
                id: selectedFlight.inbound.id,
                revision: selectedFlight.inbound.revision,
                date: returnDate.value,
                seats: returnSeats
            } : null,
            method: method.value
        });
        const ticket = result.bookings.find(b => b.pnr === result.pnr);
        clearBooking();
        confirmation.textContent = "Demo payment successful. PNR " + ticket.pnr + " | " +
            ticket.name + " | " + ticket.trip;
    } catch (error) {
        await refresh();
        confirmation.textContent = error.message;
    }
    confirmation.hidden = false;
    confirmation.scrollIntoView({ block: "nearest" });
};

async function cancelBooking(booking) {
    if (!confirm("Cancel booking " + booking.pnr + "?")) return;
    try {
        await request("cancel", { pnr: booking.pnr });
        confirmation.hidden = true;
    } catch (error) {
        bookingStatus.textContent = error.message;
    }
}

function showBookings() {
    showSeats();
    bookingsList.replaceChildren();
    const { email, bookings } = state;
    account.textContent = email ? "Log out" : "Sign in / Register";
    document.getElementById("identity").textContent = email ?
        "Signed in as " + email : "Sign in to see your demo bookings.";
    bookingStatus.textContent = email && !bookings.length ? "No bookings yet." : "";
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
const editor = document.getElementById("editor");
const editFlight = document.getElementById("editFlight");
const editError = document.getElementById("editError");
let editing = null;

function openEditor(flight = null) {
    editing = flight;
    const locked = flight && state.dashboard.locked.includes(flight.id);
    document.getElementById("editorTitle").textContent = flight ? "Edit flight" : "Add flight";
    document.getElementById("editorNote").textContent = locked ?
        "This flight has bookings. New fares apply to future purchases only." :
        "Repeats daily. An earlier arrival time means the next day.";
    editError.textContent = "";
    for (const input of editFlight.querySelectorAll("input")) {
        input.value = flight ? flight[input.name] : "";
        input.readOnly = Boolean(locked && input.name !== "fare");
    }
    editor.showModal();
}

document.getElementById("addFlight").onclick = () => openEditor();
document.getElementById("closeEditor").onclick = () => editor.close();
editFlight.onsubmit = async function (event) {
    event.preventDefault();
    const data = {};
    for (const [key, value] of new FormData(editFlight)) data[key] = value.trim();
    data.fare = Number(data.fare);
    if (editing) {
        data.id = editing.id;
        data.revision = editing.revision;
    }
    event.submitter.disabled = true;
    try {
        await request(editing ? "admin/edit" : "admin/add", data);
        editor.close();
        document.getElementById("adminStatus").textContent = "Flight saved.";
    } catch (error) {
        editError.textContent = error.message;
    } finally {
        event.submitter.disabled = false;
    }
};

const routeMetric = document.getElementById("routeMetric");

function drawBars(id, rows, max) {
    const chart = document.getElementById(id);
    chart.replaceChildren();
    for (const [label, number] of rows) {
        const row = document.createElement("div");
        row.className = "chartRow";
        const value = document.createElement("strong");
        value.textContent = number.toLocaleString("en-IN");
        const bar = document.createElement("span");
        bar.style.width = (100 * number / max) + "%";
        row.append(label, value, bar);
        chart.append(row);
    }
}

function drawRoutes() {
    if (!state.dashboard) return;
    const metric = routeMetric.value;
    const routes = [...state.dashboard.analytics.routes]
        .sort((a, b) => b[metric] - a[metric] || a.label.localeCompare(b.label))
        .slice(0, 5);
    drawBars("routesChart", routes.map(r => [r.label, r[metric]]), routes[0]?.[metric] || 1);
}

routeMetric.onchange = drawRoutes;

function showAnalytics(dashboard) {
    const stats = dashboard.analytics;
    const count = dashboard.tickets.length;
    const metrics = document.getElementById("metrics");
    metrics.replaceChildren();
    for (const [label, value] of [
        ["Bookings", count], ["Passengers", stats.passengers],
        ["Round trips", stats.roundTrips], ["Simulated revenue", "₹" + stats.revenue.toLocaleString("en-IN")]
    ]) {
        const card = document.createElement("div");
        const amount = document.createElement("strong");
        amount.textContent = value;
        card.append(label, amount);
        metrics.append(card);
    }
    const note = document.getElementById("analyticsNote");
    note.textContent = count ? "Includes saved bookings only. Cancelled bookings are excluded." :
        "No bookings yet. Confirm a demo booking to see the charts.";
    if (stats.missing) note.textContent += " Bookings without a recorded fare excluded from revenue: " + stats.missing;
    document.getElementById("charts").hidden = !count;
    drawRoutes();
    drawBars("cabinChart", Object.entries(stats.cabins), stats.passengers || 1);
    drawBars("tripChart", [["One-way", count - stats.roundTrips], ["Round trip", stats.roundTrips]], count || 1);
}

function showDashboard() {
    const dashboard = state.dashboard;
    document.getElementById("adminLink").hidden = !dashboard;
    document.getElementById("dashboard").hidden = !dashboard;
    const schedule = document.getElementById("schedule");
    const users = document.getElementById("users");
    const tickets = document.getElementById("tickets");
    schedule.replaceChildren();
    users.replaceChildren();
    tickets.replaceChildren();
    if (!dashboard) {
        if (editor.open) editor.close();
        return;
    }

    document.getElementById("totals").textContent =
        (flights.length - state.paused.length) + " active departures · " +
        dashboard.users.length + " users";
    showAnalytics(dashboard);

    function row(list, text, action, route, data) {
        const item = document.createElement("li");
        item.textContent = text;
        if (action) {
            const button = document.createElement("button");
            button.textContent = action;
            button.onclick = async () => {
                if (!confirm(action + "?\n" + text)) return;
                const status = document.getElementById("adminStatus");
                button.disabled = true;
                try {
                    await request("admin/" + route, data);
                    status.textContent = "Updated successfully.";
                    if (route === "cancel") confirmation.hidden = true;
                } catch (error) {
                    status.textContent = error.message;
                    button.disabled = false;
                }
            };
            item.append(button);
        }
        list.append(item);
        return item;
    }

    flights.forEach(flight => {
        const { id, revision } = flight;
        const paused = state.paused.includes(id);
        const text = flight.from + " → " + flight.to + " · " + flight.airline + " · " +
            times(flight) + " · ₹" + flight.fare.toLocaleString("en-IN");
        const item = row(schedule, text,
            paused ? "Resume" : "Pause", "flight", { id, enabled: paused });
        const edit = document.createElement("button");
        edit.textContent = dashboard.locked.includes(id) ? "Edit fare" : "Edit";
        edit.onclick = () => openEditor(flight);
        item.append(edit);
        if (!dashboard.locked.includes(id)) {
            const remove = document.createElement("button");
            remove.textContent = "Delete";
            remove.onclick = async () => {
                if (!confirm("Delete this daily flight?\n" + text)) return;
                const status = document.getElementById("adminStatus");
                try {
                    await request("admin/delete", { id, revision });
                    status.textContent = "Flight deleted.";
                } catch (error) {
                    status.textContent = error.message;
                }
            };
            item.append(remove);
        }
    });
    for (const user of dashboard.users) {
        const label = user.email + (user.privileged ? " (Admin)" : user.blocked ? " (Suspended)" : "");
        row(users, label, user.privileged ? null : user.blocked ? "Reactivate" : "Suspend",
            "user", { id: user.id, enabled: Boolean(user.blocked) });
    }
    if (!dashboard.tickets.length) tickets.textContent = "No bookings yet.";
    for (const ticket of dashboard.tickets) {
        row(tickets, ticket.pnr + " · " + ticket.email + " · " + ticket.name + " · " + ticket.trip,
            "Cancel booking", "cancel", { pnr: ticket.pnr });
    }
}

async function refresh() {
    try {
        await request("state");
        const notice = sessionStorage.getItem("sessionNotice");
        if (notice) {
            sessionStorage.removeItem("sessionNotice");
            bookingStatus.textContent = notice;
            if (!state.email) {
                openAuth(null);
                authError.textContent = notice;
            }
        }
    } catch (error) {
        bookingStatus.textContent = error.message;
        showSeats();
    }
}

window.addEventListener("pageshow", refresh);
document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !checkout.open) refresh();
});
