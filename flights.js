// Sample departures repeat every day.
const sampleFlights = [
    { from: "Delhi", to: "Mumbai", airline: "IndiGo", time: "08:30", arrival: "10:40", fare: 4500 },
    { from: "Delhi", to: "Mumbai", airline: "Air India", time: "16:00", arrival: "18:15", fare: 5200 },
    { from: "Mumbai", to: "Delhi", airline: "Akasa Air", time: "14:20", arrival: "16:35", fare: 4100 },
    { from: "Delhi", to: "Kolkata", airline: "Air India", time: "12:30", arrival: "14:45", fare: 4800 },
    { from: "Kolkata", to: "Delhi", airline: "IndiGo", time: "18:10", arrival: "20:30", fare: 4600 },
    { from: "Mumbai", to: "Bengaluru", airline: "IndiGo", time: "10:45", arrival: "12:25", fare: 3500 },
    { from: "Bengaluru", to: "Mumbai", airline: "Akasa Air", time: "19:20", arrival: "21:05", fare: 3900 }
];

// Both the browser and the server use the same cabin rules.
const cabins = {
    Economy: {
        multiplier: 1,
        seats: [1, 2, 3, 4, 5].flatMap(row => ["A", "B", "C", "D"].map(letter => row + letter))
    },
    Business: {
        multiplier: 2,
        seats: [6, 7, 8, 9].flatMap(row => [row + "A", row + "D"])
    }
};

if (typeof module !== "undefined") module.exports = { sampleFlights, cabins };
