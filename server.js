const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const flights = require("./flights.js");

const db = new DatabaseSync(require.main === module ? path.join(__dirname, "accounts.sqlite") : ":memory:");
db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY, email TEXT UNIQUE, salt TEXT, hash TEXT
    );
    CREATE TABLE IF NOT EXISTS tickets (
        pnr TEXT PRIMARY KEY, owner INTEGER REFERENCES users(id),
        name TEXT, trip TEXT, flight TEXT, seats TEXT
    );
    CREATE TABLE IF NOT EXISTS admin (
        slot INTEGER PRIMARY KEY CHECK(slot=1), owner INTEGER REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS suspended (owner INTEGER PRIMARY KEY REFERENCES users(id));
    CREATE TABLE IF NOT EXISTS paused (flight INTEGER PRIMARY KEY);
`);

function isAdmin(id) {
    return !!db.prepare("SELECT 1 FROM admin WHERE owner=?").get(id);
}

function suspended(id) {
    return !!db.prepare("SELECT 1 FROM suspended WHERE owner=?").get(id);
}

const sessions = new Map();
const token = () => crypto.randomBytes(32).toString("hex");
const hash = (password, salt) => crypto.scryptSync(password, salt, 64);

function check(condition, message = "Invalid request.", status = 400) {
    if (!condition) throw Object.assign(new Error(message), { status });
}

function state(user) {
    const paused = db.prepare("SELECT flight FROM paused").all().map(row => row.flight);
    if (!user) return { email: null, bookings: [], occupied: [], paused };
    const bookings = db.prepare("SELECT pnr,name,trip FROM tickets WHERE owner=? ORDER BY rowid DESC").all(user.id);
    const occupied = db.prepare("SELECT flight,seats FROM tickets").all();
    for (const row of occupied) row.seats = JSON.parse(row.seats);
    const result = { email: user.email, bookings, occupied, paused };
    if (isAdmin(user.id)) {
        result.dashboard = {
            users: db.prepare(`SELECT id,email,admin.owner IS NOT NULL AS privileged,
                suspended.owner IS NOT NULL AS blocked FROM users
                LEFT JOIN admin ON admin.owner=users.id
                LEFT JOIN suspended ON suspended.owner=users.id ORDER BY id`).all(),
            tickets: db.prepare(`SELECT pnr,email,name,trip FROM tickets JOIN users
                ON users.id=tickets.owner ORDER BY tickets.rowid DESC`).all()
        };
    }
    return result;
}

function manage(user, route, data) {
    check(isAdmin(user.id), "Admin access required.", 403);
    const { id, enabled } = data;
    if (route === "/admin/cancel") {
        check(typeof data.pnr === "string" &&
            db.prepare("DELETE FROM tickets WHERE pnr=?").run(data.pnr).changes, "Booking unavailable.");
    } else {
        check(Number.isInteger(id) && typeof enabled === "boolean");
        if (route === "/admin/user") {
            check(id !== user.id && db.prepare("SELECT id FROM users WHERE id=?").get(id));
            db.prepare(enabled ? "DELETE FROM suspended WHERE owner=?" :
                "INSERT OR IGNORE INTO suspended VALUES(?)").run(id);
            if (!enabled) {
                for (const [key, session] of sessions) {
                    if (session.user.id === id) sessions.delete(key);
                }
            }
        } else {
            check(route === "/admin/flight" && flights[id]);
            db.prepare(enabled ? "DELETE FROM paused WHERE flight=?" :
                "INSERT OR IGNORE INTO paused VALUES(?)").run(id);
        }
    }
    return state(user);
}

function reserve(user, data) {
    const { index, date, passengers, seats, method } = data;
    const f = flights[index];
    check(Number.isInteger(index) && f && /^\d{4}-\d{2}-\d{2}$/.test(date));
    check(!db.prepare("SELECT 1 FROM paused WHERE flight=?").get(index), "This departure is paused.");
    check(Date.parse(date) > 0 && new Date(date).toISOString().startsWith(date));
    check(new Date(date + "T" + f.time) > new Date(), "Flight has departed.");
    check(["UPI", "Debit card", "Credit card"].includes(method));
    check(Array.isArray(passengers) && passengers.length >= 1 && passengers.length <= 6);
    check(passengers.every(n => typeof n === "string" && n.trim() && n.length <= 80));
    check(Array.isArray(seats) && seats.length === passengers.length && new Set(seats).size === seats.length);
    check(seats.every(s => typeof s === "string" && /^[1-5][A-D]$/.test(s)));

    const flight = [f.from, f.to, f.airline, f.time, date].join("|");
    const name = passengers.map((n,i) => n.trim() + " (Seat " + seats[i] + ")").join(", ");
    const total = (f.fare * seats.length).toLocaleString("en-IN");
    const trip = f.from + " to " + f.to + " on " + date + " | " + f.airline +
        " at " + f.time + " | Total ₹" + total + " | Demo payment via " + method;

    db.exec("BEGIN IMMEDIATE");
    try {
        const taken = db.prepare("SELECT seats FROM tickets WHERE flight=?").all(flight)
            .flatMap(row => JSON.parse(row.seats));
        check(!seats.some(s => taken.includes(s)), "Seat already booked. Choose another seat.");
        const pnr = crypto.randomBytes(5).toString("hex").toUpperCase();
        db.prepare("INSERT INTO tickets VALUES(?,?,?,?,?,?)")
            .run(pnr, user.id, name, trip, flight, JSON.stringify(seats));
        db.exec("COMMIT");
        return pnr;
    } catch (error) {
        db.exec("ROLLBACK");
        throw error;
    }
}

function api(route, data, req, res) {
    const sid = req.headers.cookie?.match(/(?:^|; *)flightSession=([a-f0-9]+)/)?.[1];
    const session = sessions.get(sid);
    const user = session?.expires > Date.now() && !suspended(session.user.id) ? session.user : null;
    if (route === "/state") return state(user);

    if (route === "/register" || route === "/login") {
        const email = String(data.email).trim().toLowerCase();
        check(email.length <= 150 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), "Enter a valid email.");
        check(typeof data.password === "string" && data.password.length >= 8 && data.password.length <= 128,
            "Use a password with 8 to 128 characters.");
        const find = db.prepare("SELECT * FROM users WHERE email=?");
        let row = find.get(email);
        if (route === "/register") {
            check(!row, "Email already registered. Sign in instead.");
            const salt = token();
            db.prepare("INSERT INTO users(email,salt,hash) VALUES(?,?,?)")
                .run(email, salt, hash(data.password, salt).toString("hex"));
            row = find.get(email);
        } else {
            check(row && crypto.timingSafeEqual(hash(data.password, row.salt), Buffer.from(row.hash, "hex")),
                "Incorrect email or password.");
        }
        check(!suspended(row.id), "This account is suspended.", 403);
        const key = token();
        const account = { id: row.id, email };
        sessions.delete(sid);
        sessions.set(key, { user: account, expires: Date.now() + 28800000 });
        res.setHeader("Set-Cookie", "flightSession=" + key + "; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800");
        return state(account);
    }

    check(user && user.email === data.account, "Session changed. Sign in again.", 401);
    if (route.startsWith("/admin/")) return manage(user, route, data);
    if (route === "/logout") {
        sessions.delete(sid);
        res.setHeader("Set-Cookie", "flightSession=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
        return state(null);
    }
    if (route === "/book") {
        const pnr = reserve(user, data);
        return { ...state(user), pnr };
    }
    check(route === "/cancel" && typeof data.pnr === "string");
    check(db.prepare("DELETE FROM tickets WHERE owner=? AND pnr=?").run(user.id, data.pnr).changes,
        "Booking unavailable.");
    return state(user);
}

const files = new Map([["/", "index.html"], ["/index.html", "index.html"],
    ["/script.js", "script.js"], ["/flights.js", "flights.js"], ["/style.css", "style.css"]]);
const server = http.createServer(async (req,res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    try {
        const host = req.headers.host;
        const port = server.address().port;
        check(host === "127.0.0.1:" + port || host === "localhost:" + port);
        if (req.method === "GET" && files.has(req.url)) {
            const file = files.get(req.url);
            const type = file.endsWith(".js") ? "javascript" : path.extname(file).slice(1);
            res.setHeader("Content-Type", "text/" + type + "; charset=utf-8");
            return res.end(fs.readFileSync(path.join(__dirname, file)));
        }
        check(req.method === "POST" && req.headers["content-type"] === "application/json");
        check(!req.headers.origin || req.headers.origin === "http://" + host);
        req.setEncoding("utf8");
        let body = "";
        for await (const chunk of req) {
            body += chunk;
            check(body.length <= 8192);
        }
        res.end(JSON.stringify(api(req.url, JSON.parse(body), req, res)));
    } catch (error) {
        res.statusCode = error.status || 400;
        res.end(JSON.stringify({ error: error.status ? error.message : "Request failed." }));
    }
});
if (require.main === module && process.argv[2] === "admin") {
    const id = Number(process.argv[3]);
    if (!Number.isInteger(id) || !db.prepare("SELECT id FROM users WHERE id=?").get(id) || suspended(id)) {
        console.error("Choose an active user ID with node server.js admin <id>");
        process.exitCode = 1;
    } else {
        db.prepare("INSERT OR REPLACE INTO admin(slot,owner) VALUES(1,?)").run(id);
        console.log("Admin account ID", id);
    }
} else if (require.main === module) {
    server.listen(3000, "127.0.0.1", () => console.log("Open http://127.0.0.1:3000 and keep this window open."));
}
module.exports = server;
