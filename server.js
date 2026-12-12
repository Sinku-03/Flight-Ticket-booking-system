const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const { sampleFlights, cabins } = require("./flights.js");

const port = Number(process.env.PORT || 3000);
const bindHost = process.env.BIND_HOST || "127.0.0.1";
const publicURL = process.env.PUBLIC_ORIGIN ? new URL(process.env.PUBLIC_ORIGIN) : null;
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
if (publicURL && (publicURL.protocol !== "https:" || publicURL.href !== publicURL.origin + "/")) {
    throw new Error("PUBLIC_ORIGIN must be an HTTPS origin without a path.");
}
const dataDir = process.env.DATA_DIR || __dirname;
if (publicURL && (!process.env.DATA_DIR || path.resolve(dataDir) === __dirname)) {
    throw new Error("Hosted mode requires a separate DATA_DIR for demo accounts.");
}
if (require.main === module) fs.mkdirSync(dataDir, { recursive: true });
const db = new DatabaseSync(require.main === module ? path.join(dataDir, "accounts.sqlite") : ":memory:");
const cookieFlags = "; HttpOnly; SameSite=Strict; Path=/" + (publicURL ? "; Secure" : "");
db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY, email TEXT UNIQUE, salt TEXT, hash TEXT
    );
    CREATE TABLE IF NOT EXISTS profiles (
        owner INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL, phone TEXT NOT NULL, city TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tickets (
        pnr TEXT PRIMARY KEY, owner INTEGER REFERENCES users(id),
        name TEXT, trip TEXT, flight TEXT, seats TEXT
    );
    CREATE TABLE IF NOT EXISTS return_legs (
        pnr TEXT PRIMARY KEY REFERENCES tickets(pnr) ON DELETE CASCADE,
        flight TEXT NOT NULL, seats TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ticket_fares (
        pnr TEXT PRIMARY KEY REFERENCES tickets(pnr) ON DELETE CASCADE,
        amount INTEGER NOT NULL, cabin TEXT NOT NULL
    );
    CREATE VIEW IF NOT EXISTS reserved_seats AS
        SELECT flight,seats FROM tickets UNION ALL SELECT flight,seats FROM return_legs;
    CREATE TABLE IF NOT EXISTS admin (
        slot INTEGER PRIMARY KEY CHECK(slot=1), owner INTEGER REFERENCES users(id)
    );
    CREATE TABLE IF NOT EXISTS suspended (owner INTEGER PRIMARY KEY REFERENCES users(id));
    CREATE TABLE IF NOT EXISTS paused (flight INTEGER PRIMARY KEY);
`);

// Keep the original array indexes as IDs so existing pauses still apply.
if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='flights'").get()) {
    db.exec(`BEGIN IMMEDIATE;
        CREATE TABLE flights (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            origin TEXT NOT NULL COLLATE NOCASE, destination TEXT NOT NULL COLLATE NOCASE,
            airline TEXT NOT NULL COLLATE NOCASE, time TEXT NOT NULL, arrival TEXT NOT NULL,
            fare INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
            UNIQUE(origin,destination,airline,time)
        )`);
    const seed = db.prepare("INSERT INTO flights(id,origin,destination,airline,time,arrival,fare) VALUES(?,?,?,?,?,?,?)");
    sampleFlights.forEach((f,i) => seed.run(i,f.from,f.to,f.airline,f.time,f.arrival,f.fare));
    db.exec("COMMIT");
}

const scheduleSQL = 'SELECT id,origin AS "from",destination AS "to",airline,time,arrival,fare,revision FROM flights';
const findFlight = db.prepare(scheduleSQL + " WHERE id=?");
function hasTickets(f) {
    const prefix = [f.from, f.to, f.airline, f.time, ""].join("|");
    return !!db.prepare("SELECT 1 FROM reserved_seats WHERE instr(flight,?)=1 LIMIT 1").get(prefix);
}

function changeFlight(route, data) {
    const existing = route !== "/admin/add";
    const old = existing && Number.isInteger(data.id) && findFlight.get(data.id);
    check(!existing || (old && old.revision === data.revision), "Schedule changed. Refresh and try again.");
    const locked = old && hasTickets(old);
    if (route === "/admin/delete") {
        check(!locked, "This flight has bookings. Pause it instead.");
        db.prepare("DELETE FROM paused WHERE flight=?").run(old.id);
        db.prepare("DELETE FROM flights WHERE id=?").run(old.id);
        return;
    }
    const { from, to, airline, time, arrival, fare } = data;
    check([from,to,airline].every(s => typeof s === "string" && s === s.trim() &&
        s.length > 0 && s.length <= 60 && !/[|\x00-\x1f]/.test(s)), "Enter valid city and airline names.");
    check(from.toLowerCase() !== to.toLowerCase(), "Choose two different cities.");
    check([time,arrival].every(t => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t))
        && time !== arrival, "Enter distinct departure and arrival times.");
    check(Number.isInteger(fare) && fare > 0 && fare <= 1000000, "Enter a whole fare from ₹1 to ₹10,00,000.");
    check(!locked || ["from","to","airline","time","arrival"].every(k => data[k] === old[k]),
        "Only the fare can change while this flight has bookings.");
    check(!db.prepare("SELECT 1 FROM flights WHERE origin=? AND destination=? AND airline=? AND time=? AND id<>?")
        .get(from,to,airline,time,existing ? old.id : -1), "This departure already exists.");
    if (existing) {
        db.prepare("UPDATE flights SET origin=?,destination=?,airline=?,time=?,arrival=?,fare=?,revision=revision+1 WHERE id=?")
            .run(from,to,airline,time,arrival,fare,old.id);
    } else {
        db.prepare("INSERT INTO flights(origin,destination,airline,time,arrival,fare) VALUES(?,?,?,?,?,?)")
            .run(from,to,airline,time,arrival,fare);
    }
}

function isAdmin(id) {
    return !!db.prepare("SELECT 1 FROM admin WHERE owner=?").get(id);
}

function suspended(id) {
    return !!db.prepare("SELECT 1 FROM suspended WHERE owner=?").get(id);
}

const sessions = new Map();
const failures = new Map();
const minute = 60_000;
setInterval(() => {
    const now = Date.now();
    for (const store of [sessions, failures]) {
        for (const [key, entry] of store) {
            if (entry.expires <= now) store.delete(key);
        }
    }
}, minute).unref();

function verifyPassword(row, password, key, message) {
    const now = Date.now();
    let attempts = failures.get(key);
    if (!attempts || attempts.expires <= now) attempts = { count: 0, expires: now + minute };
    check(attempts.count < 5, "Too many unsuccessful attempts. Try again in one minute.", 429);
    const candidate = hash(password, row?.salt || "unregistered");
    if (!row || !crypto.timingSafeEqual(candidate, Buffer.from(row.hash, "hex"))) {
        attempts.count++;
        failures.set(key, attempts);
        check(false, message);
    }
    failures.delete(key);
}
const token = () => crypto.randomBytes(32).toString("hex");
const hash = (password, salt) => crypto.scryptSync(password, salt, 64);

function checkPassword(value) {
    check(typeof value === "string" && value.length >= 8 && value.length <= 128,
        "Use a password with 8 to 128 characters.");
}

function startSession(user, res) {
    const key = token();
    sessions.set(key, { user, expires: Date.now() + 28800000 });
    res.setHeader("Set-Cookie", "flightSession=" + key + cookieFlags + "; Max-Age=28800");
}

function check(condition, message = "Invalid request.", status = 400) {
    if (!condition) throw Object.assign(new Error(message), { status });
}

function analytics() {
    const rows = db.prepare(`SELECT t.trip, t.flight, t.seats, r.flight AS inbound, f.amount, f.cabin
        FROM tickets t LEFT JOIN return_legs r ON r.pnr=t.pnr
        LEFT JOIN ticket_fares f ON f.pnr=t.pnr`).all();
    const stats = { revenue: 0, missing: 0, passengers: 0, roundTrips: 0,
        cabins: { Economy: 0, Business: 0 }, routes: [] };
    const routes = new Map();
    for (const row of rows) {
        const size = JSON.parse(row.seats).length;
        stats.passengers += size;
        if (row.inbound) stats.roundTrips++;
        // Older tickets recorded the original fare only in the printed summary.
        const legacy = row.amount == null && row.trip.match(/\| Total ₹([\d,]+) \| Demo payment via /);
        if (row.amount != null) stats.revenue += row.amount;
        else if (legacy) stats.revenue += Number(legacy[1].replaceAll(",", ""));
        else stats.missing++;
        const cabin = row.cabin || (row.trip.startsWith("Business | ") ? "Business" : "Economy");
        stats.cabins[cabin] += size;

        for (const leg of [row.flight, row.inbound]) {
            if (!leg) continue;
            const [from, to] = leg.split("|");
            const label = from + " → " + to;
            const key = label.toLowerCase();
            if (!routes.has(key)) routes.set(key, { label, seats: 0, bookings: 0 });
            const route = routes.get(key);
            route.seats += size;
            route.bookings++;
        }
    }
    stats.routes = [...routes.values()];
    return stats;
}

function state(user) {
    const paused = db.prepare("SELECT flight FROM paused").all().map(row => row.flight);
    const flights = db.prepare(scheduleSQL + " ORDER BY id").all();
    if (!user) return { email: null, bookings: [], occupied: [], paused, flights };
    const bookings = db.prepare("SELECT pnr,name,trip FROM tickets WHERE owner=? ORDER BY rowid DESC").all(user.id);
    const occupied = db.prepare("SELECT flight,seats FROM reserved_seats").all();
    for (const row of occupied) row.seats = JSON.parse(row.seats);
    const result = { email: user.email, bookings, occupied, paused, flights };
    result.profile = db.prepare("SELECT name,phone,city FROM profiles WHERE owner=?").get(user.id)
        || { name: "", phone: "", city: "" };
    if (isAdmin(user.id)) {
        result.dashboard = {
            analytics: analytics(),
            locked: flights.filter(hasTickets).map(f => f.id),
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
    if (["/admin/add","/admin/edit","/admin/delete"].includes(route)) {
        db.exec("BEGIN IMMEDIATE");
        try {
            changeFlight(route, data);
            db.exec("COMMIT");
        } catch (error) {
            db.exec("ROLLBACK");
            throw error;
        }
    } else if (route === "/admin/cancel") {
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
            check(route === "/admin/flight" && findFlight.get(id));
            db.prepare(enabled ? "DELETE FROM paused WHERE flight=?" :
                "INSERT OR IGNORE INTO paused VALUES(?)").run(id);
        }
    }
    return state(user);
}

function validateLeg(data, passengers, cabin) {
    const { id, date, seats } = data;
    const f = Number.isInteger(id) && findFlight.get(id);
    check(f && f.revision === data.revision, "The schedule or fare changed. Search again.");
    check(typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date),
        "Select a valid travel date.");
    check(!db.prepare("SELECT 1 FROM paused WHERE flight=?").get(id), "This departure is paused.");
    check(new Date(date + "T" + f.time + "+05:30") > new Date(), "Flight has departed.");
    check(Array.isArray(seats) && seats.length === passengers.length && new Set(seats).size === seats.length,
        "Choose a different seat for each passenger.");
    check(seats.every(s => cabin.seats.includes(s)), "Choose seats in the selected cabin.");

    const flight = [f.from, f.to, f.airline, f.time, date].join("|");
    const taken = db.prepare("SELECT seats FROM reserved_seats WHERE flight=?").all(flight)
        .flatMap(row => JSON.parse(row.seats));
    check(!seats.some(s => taken.includes(s)), "Seat already booked. Choose another seat.", 409);
    const arrival = new Date(date + "T" + f.arrival + "+05:30");
    if (f.arrival < f.time) arrival.setUTCDate(arrival.getUTCDate() + 1);
    const summary = f.from + " to " + f.to + " on " + date + " | " + f.airline +
        " " + f.time + " - " + f.arrival + (f.arrival < f.time ? " (+1 day)" : "");
    return { f, flight, arrival, summary, seats };
}

function reserve(user, data) {
    const { passengers, method, inbound, cabin = "Economy" } = data;
    check(typeof cabin === "string" && Object.hasOwn(cabins, cabin), "Invalid cabin.");
    check(["UPI", "Debit card", "Credit card"].includes(method));
    check(inbound == null || (typeof inbound === "object" && !Array.isArray(inbound)), "Invalid return flight.");
    check(Array.isArray(passengers) && passengers.length >= 1 && passengers.length <= 6,
        "Choose between one and six passengers.");
    check(passengers.every(n => typeof n === "string" && n.trim() && n.length <= 80 && !/[\x00-\x1f]/.test(n)),
        "Enter a name of up to 80 characters for each passenger.");
    db.exec("BEGIN IMMEDIATE");
    try {
        const out = validateLeg(data, passengers, cabins[cabin]);
        const back = inbound ? validateLeg(inbound, passengers, cabins[cabin]) : null;
        if (back) {
            check(back.f.from.toLowerCase() === out.f.to.toLowerCase() &&
                back.f.to.toLowerCase() === out.f.from.toLowerCase(), "Invalid return route.");
            check(new Date(inbound.date + "T" + back.f.time + "+05:30") > out.arrival,
                "Return flight must depart after arrival.");
        }
        const name = passengers.map((n,i) => n.trim() + (back ?
            " (Outbound " + out.seats[i] + ", return " + back.seats[i] + ")" :
            " (Seat " + out.seats[i] + ")")).join(", ");
        const total = (out.f.fare + (back?.f.fare || 0)) * cabins[cabin].multiplier * passengers.length;
        const trip = cabin + " | " + out.summary + (back ? " | Return: " + back.summary : "") +
            " | Total ₹" + total.toLocaleString("en-IN") + " | Demo payment via " + method;
        const pnr = crypto.randomBytes(5).toString("hex").toUpperCase();
        db.prepare("INSERT INTO tickets VALUES(?,?,?,?,?,?)")
            .run(pnr, user.id, name, trip, out.flight, JSON.stringify(out.seats));
        db.prepare("INSERT INTO ticket_fares VALUES(?,?,?)").run(pnr, total, cabin);
        if (back) db.prepare("INSERT INTO return_legs VALUES(?,?,?)")
            .run(pnr, back.flight, JSON.stringify(back.seats));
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
        const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
        check(email.length <= 150 && !/[\x00-\x1f]/.test(email) && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), "Enter a valid email.");
        checkPassword(data.password);
        const find = db.prepare("SELECT * FROM users WHERE email=?");
        let row = find.get(email);
        if (route === "/register") {
            check(!row, "Email already registered. Sign in instead.");
            const salt = token();
            db.prepare("INSERT INTO users(email,salt,hash) VALUES(?,?,?)")
                .run(email, salt, hash(data.password, salt).toString("hex"));
            row = find.get(email);
        } else {
            verifyPassword(row, data.password, "login:" + email, "Incorrect email or password.");
        }
        check(!suspended(row.id), "This account is suspended.", 403);
        const account = { id: row.id, email };
        sessions.delete(sid);
        startSession(account, res);
        return state(account);
    }

    check(user && user.email === data.account, "Session changed. Sign in again.", 401);
    if (route === "/profile") {
        const { name, phone, city } = data;
        check([name, phone, city].every(s => typeof s === "string" && s.length <= 80 && !/[\x00-\x1f]/.test(s)),
            "Use up to 80 characters per field.");
        check(!phone.trim() || /^\+?\d{7,15}$/.test(phone.trim()), "Use 7–15 digits with an optional leading +.");
        db.prepare(`INSERT INTO profiles(owner,name,phone,city) VALUES(?,?,?,?)
            ON CONFLICT(owner) DO UPDATE SET name=excluded.name,phone=excluded.phone,city=excluded.city`)
            .run(user.id, name.trim(), phone.trim(), city.trim());
        return state(user);
    }
    if (route === "/password") {
        checkPassword(data.currentPassword);
        checkPassword(data.newPassword);
        const row = db.prepare("SELECT salt,hash FROM users WHERE id=?").get(user.id);
        verifyPassword(row, data.currentPassword, "change:" + user.id, "Current password is incorrect.");
        check(data.currentPassword !== data.newPassword, "Choose a different password.");
        const salt = token();
        db.prepare("UPDATE users SET salt=?,hash=? WHERE id=?")
            .run(salt, hash(data.newPassword, salt).toString("hex"), user.id);
        for (const [key, active] of sessions) {
            if (active.user.id === user.id) sessions.delete(key);
        }
        startSession(user, res);
        return state(user);
    }
    if (route.startsWith("/admin/")) return manage(user, route, data);
    if (route === "/logout") {
        sessions.delete(sid);
        res.setHeader("Set-Cookie", "flightSession=" + cookieFlags + "; Max-Age=0");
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
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Content-Security-Policy", "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    res.setHeader("Content-Type", "application/json");
    try {
        const host = req.headers.host;
        const port = server.address().port;
        if (req.method === "GET" && req.url === "/health") {
            db.prepare("SELECT 1 FROM users LIMIT 1").get();
            return res.end(JSON.stringify({ status: "ok" }));
        }
        check(publicURL ? host === publicURL.host :
            host === "127.0.0.1:" + port || host === "localhost:" + port, "Invalid host.", 403);
        if (req.method === "GET" && files.has(req.url)) {
            const file = files.get(req.url);
            const type = file.endsWith(".js") ? "javascript" : path.extname(file).slice(1);
            res.setHeader("Content-Type", "text/" + type + "; charset=utf-8");
            return res.end(fs.readFileSync(path.join(__dirname, file)));
        }
        check(req.method === "POST", "Page not found.", 404);
        check(req.headers["content-type"]?.split(";")[0].trim() === "application/json", "Expected JSON.", 415);
        const expectedOrigin = publicURL ? publicURL.origin : "http://" + host;
        check(req.headers.origin === expectedOrigin || (!publicURL && !req.headers.origin), "Origin not allowed.", 403);
        check(!req.headers["content-length"] || Number(req.headers["content-length"]) <= 8192,
            "Request too large.", 413);
        req.setEncoding("utf8");
        let body = "";
        for await (const chunk of req) {
            body += chunk;
            check(Buffer.byteLength(body) <= 8192, "Request too large.", 413);
        }
        let data;
        try {
            data = JSON.parse(body);
        } catch {
            check(false, "Invalid JSON.");
        }
        check(data && typeof data === "object" && !Array.isArray(data), "Expected a JSON object.");
        res.end(JSON.stringify(api(req.url, data, req, res)));
    } catch (error) {
        res.statusCode = error.status || 500;
        if (error.status === 429) res.setHeader("Retry-After", "60");
        res.end(JSON.stringify({ error: error.status ? error.message : "Server error. Please try again." }));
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
    server.listen(port, bindHost, () => console.log("Skyfall running at " +
        (publicURL?.origin || "http://127.0.0.1:" + port)));
}
module.exports = server;
