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

if (typeof module !== "undefined") module.exports = flights;
