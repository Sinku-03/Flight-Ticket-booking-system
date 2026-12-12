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

form.oninput = function () {
    result.textContent = "";
    list.replaceChildren();
};

form.onsubmit = function (event) {
    event.preventDefault();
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
        list.append(item);
    }
};
