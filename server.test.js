const test = require("node:test");
const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
function loadServer(origin) {
    const original = process.env;
    try {
        process.env = { ...original, PUBLIC_ORIGIN: origin, PORT: "3000", DATA_DIR: "test-data" };
        delete require.cache[require.resolve("./server.js")];
        return require("./server.js");
    } finally {
        process.env = original;
    }
}
const server = loadServer("");

// Exercise the HTTP handler without opening a port. Importing server.js uses in-memory SQLite.
server.address = () => ({ port: 3000 });

test("Health check and hosted HTTPS configuration", async () => {
    const origin = "https://skyfall.example.org";
    assert.throws(() => loadServer("http://skyfall.example.org"), /HTTPS/);
    const hosted = loadServer(origin);
    hosted.address = () => ({ port: 3000 });
    async function send(url, host, source) {
        const req = Readable.from([Buffer.from(JSON.stringify({
            email: "hosted@example.org", password: "fictional123"
        }))]);
        req.method = url === "/register" ? "POST" : "GET";
        req.url = url;
        req.headers = { host, origin: source, "content-type": "application/json" };
        const res = {
            statusCode: 200,
            setHeader(key, value) { this[key] = value; },
            end(body) { this.body = body.toString(); }
        };
        await hosted.listeners("request")[0](req, res);
        return res;
    }
    const host = new URL(origin).host;
    assert.deepEqual(JSON.parse((await send("/health", "internal")).body), { status: "ok" });
    assert.equal((await send("/", "wrong.example.org")).statusCode, 403);
    assert.match((await send("/", host)).body, /Skyfall/);
    assert.equal((await send("/accounts.sqlite", host)).statusCode, 404);
    assert.equal((await send("/register", host, "https://other.example.org")).statusCode, 403);
    const account = await send("/register", host, origin);
    assert.equal(account.statusCode, 200);
    assert.match(account["Set-Cookie"], /; Secure;/);
});
const cookies = new Map();
async function post(account, path, data = {}, status = 200, headers = {}) {
    const body = typeof data === "string" ? data : JSON.stringify({ account, ...data });
    const req = Readable.from([Buffer.from(body)]);
    req.method = "POST";
    req.url = "/" + path;
    req.headers = {
        host: "127.0.0.1:3000", "content-type": "application/json",
        cookie: cookies.get(account), ...headers
    };
    const output = {};
    const res = {
        statusCode: 200,
        setHeader(key, value) { output[key] = value; },
        end(text) { output.body = JSON.parse(text); }
    };
    await server.listeners("request")[0](req, res);
    assert.equal(res.statusCode, status, path + ": " + (output.body.error || "unexpected success"));
    assert.equal(output["X-Content-Type-Options"], "nosniff");
    assert.match(output["Content-Security-Policy"], /frame-ancestors 'none'/);
    if (output["Set-Cookie"]) {
        assert.match(output["Set-Cookie"], /HttpOnly; SameSite=Strict/);
        cookies.set(account, output["Set-Cookie"].split(";")[0]);
    }
    return output.body;
}

const register = email => post(email, "register", { email, password: "fictional123" });
const trip = {
    id: 0, revision: 1, date: "2099-01-01", passengers: ["Demo"], seats: ["1A"], method: "UPI"
};

test("Reject malformed bodies, oversized requests and other origins", async () => {
    await post("", "state", "{", 400);
    await post("", "state", "null", 400);
    await post("", "state", { text: "₹".repeat(3000) }, 413);
    await post("", "state", {}, 415, { "content-type": "text/plain" });
    await post("", "state", {}, 403, { origin: "https://example.org" });
});

test("Account boundaries and logout", async () => {
    const email = "owner@example.org";
    await post(email, "book", trip, 401);
    const state = await register(email);
    assert.equal(state.dashboard, undefined);
    await post(email, "admin/delete", { id: 0, revision: 1 }, 403);
    await post(email, "profile", { account: "different@example.org" }, 401);
    await post(email, "profile", { name: "Demo", city: "", phone: "abc" }, 400);
    await post(email, "logout");
    await post(email, "book", trip, 401);
});

test("Invalid passengers, dates, cabins and return flights leave no booking", async () => {
    const email = "validation@example.org";
    await register(email);
    for (const change of [
        { passengers: ["  "] }, { passengers: ["A","B"], seats: ["1A","1A"] },
        { date: "2099-02-30" }, { date: "2000-01-01" }, { cabin: "Business" },
        { inbound: false }, { inbound: { ...trip, id: 3, date: "2099-01-02" } }
    ]) await post(email, "book", { ...trip, ...change }, 400);
    assert.equal((await post(email, "state")).bookings.length, 0);
});

test("Round trips charge both legs and release seats together", async () => {
    const a = "first@example.org", b = "second@example.org";
    await register(a);
    await register(b);
    const inbound = { ...trip, id: 2, date: "2099-01-02" };
    const booked = await post(a, "book", { ...trip, inbound });
    assert.match(booked.bookings[0].trip, /8,600/);
    assert.equal((await post(b, "state")).bookings.length, 0);
    await post(b, "cancel", { pnr: booked.pnr }, 400);
    await post(b, "book", inbound, 409);
    await post(b, "book", { ...trip, seats: ["1B"], inbound }, 409);
    const cancelled = await post(a, "cancel", { pnr: booked.pnr });
    assert.equal(cancelled.occupied.length, 0);
    const rebooked = await post(b, "book", inbound);
    await post(b, "cancel", { pnr: rebooked.pnr });
});

test("Password changes rotate the session and reject the previous password", async () => {
    const email = "profile@example.org";
    await register(email);
    const before = cookies.get(email);
    await post(email, "password", { currentPassword: "fictional123", newPassword: "replacement456" });
    assert.notEqual(cookies.get(email), before);
    await post(email, "book", trip, 401, { cookie: before });
    await post(email, "logout");
    await post(email, "login", { email, password: "fictional123" }, 400);
    await post(email, "login", { email, password: "replacement456" });
});

test("Repeated failed checks trigger a temporary limit", async () => {
    const email = "limit@example.org";
    await register(email);
    const request = { currentPassword: "incorrect", newPassword: "replacement456" };
    for (let i = 0; i < 5; i++) await post(email, "password", request, 400);
    await post(email, "password", request, 429);
});
