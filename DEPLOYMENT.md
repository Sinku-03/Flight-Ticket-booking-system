# Deploying Skyfall

This guide prepares a single-instance demo. Use a fresh database and fictional accounts. Keep the local database and its sidecar files off the hosting service.

## Configuration

| Setting | Local default | Hosted example |
| --- | --- | --- |
| `PORT` | `3000` | Use the port assigned by the host. |
| `BIND_HOST` | `127.0.0.1` | `0.0.0.0` inside the container |
| `PUBLIC_ORIGIN` | Unset | `https://skyfall.example.org` |
| `DATA_DIR` | Project folder | `/data` on a writable volume |

Set variables in the service configuration. Skyfall does not automatically load an environment file. Replace the example origin with your real HTTPS address. Use one origin with no path, query or fragment. Hosted mode requires a separate data directory and adds the Secure attribute to session cookies.

## Check the container locally

Run these commands from the repository root with a Linux container engine running.

```bash
docker build -t skyfall-demo .
docker run --rm --name skyfall -p 127.0.0.1:3000:3000 -v skyfall-data:/data skyfall-demo
```

Stop any local server using port 3000 first. Open [the local site](http://127.0.0.1:3000) and [the health check](http://127.0.0.1:3000/health). The health check should return `{"status":"ok"}`. Use `docker stop skyfall` in another terminal to stop it. The named volume retains the demo database for the next run.

## Hosting checklist

1. Run `node server.test.js`. Check that `git ls-files -- "*.sqlite*"` prints nothing.
2. Choose a service that supports a long-running Node.js 24 process or a Dockerfile. Use one instance. SQLite needs local storage and session state lives in process memory.
3. Mount a persistent volume at `/data` with write access for the container's `node` user. Without persistent storage, a replacement container may lose accounts and tickets.
4. Set the four variables above. For a native Node.js service, start with `node server.js`. For Docker, use the included image command.
5. Terminate HTTPS at the service proxy. Preserve the public Host header, forward same-origin requests, and restrict direct access to the app port. Set the health check to `GET /health`.
6. Register a fresh demo account over HTTPS. Confirm the owner before granting admin access. Run `node server.js admin <id>` inside the same service with the same data directory, replacing the placeholder with the verified numeric ID. Never assume the first public registration belongs to you.
7. Test a round trip, print preview and cancellation. Restart the service and verify that signing in again restores the remaining bookings.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Invalid host or origin | Compare the browser address, proxy Host header and PUBLIC_ORIGIN, including nonstandard ports. |
| Database read-only error | Verify directory ownership and write permissions for SQLite and its journal. |
| Login disappears after restart | Sign in again. Sessions are in memory. Missing accounts indicate a storage configuration problem. |
| Search works but login fails | Confirm the web address points to the Node.js service and the browser is using HTTPS in hosted mode. |

Before changing the database or upgrading the service, stop writes and take a private backup of the data volume. Restore into a separate volume to verify the backup. Avoid sharing that volume across multiple application instances.
