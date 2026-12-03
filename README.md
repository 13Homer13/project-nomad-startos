<p align="center">
  <img src="icon.svg" alt="Project NOMAD Logo" width="21%">
</p>

# Project NOMAD on StartOS

> Everything not listed in this document should behave the same as upstream
> Project NOMAD. If a feature, setting, or behavior is not mentioned here,
> the upstream documentation is accurate and fully applicable — see the
> Documentation section of `instructions.md` for links.

[Project NOMAD](https://github.com/Crosstalk-Solutions/project-nomad) is an offline-first knowledge and education server: a Command Center that manages an offline library, courses, notes, data tools and a local AI assistant. On StartOS every piece runs as a daemon of this one package, with no Docker socket.

---

## Table of Contents

- [Image and Container Runtime](#image-and-container-runtime)
- [Volume and Data Layout](#volume-and-data-layout)
- [File Models](#file-models)
- [Dependencies](#dependencies)
- [Network Access and Interfaces](#network-access-and-interfaces)
- [Installation and First-Run Flow](#installation-and-first-run-flow)
- [Actions](#actions)
- [Tasks](#tasks)
- [Health Checks](#health-checks)
- [Backups and Restore](#backups-and-restore)
- [Limitations and Differences](#limitations-and-differences)
- [Quick Reference for AI Consumers](#quick-reference-for-ai-consumers)

---

## Image and Container Runtime

The Command Center image is built from the pinned upstream submodule by the root `Dockerfile`, with `patches/*.patch` applied to a copy of the source in its `patched` stage; every other image is the upstream image. All run on x86_64 and aarch64, and every daemon uses its image's own entrypoint.

The patches, each applied in numeric order:

| Patch                                    | Purpose                                                                         |
| ---------------------------------------- | ------------------------------------------------------------------------------- |
| `0001-startos-service-backend.patch`     | Docker-free service backend: fixed ports, HTTP status probing, no `dockerode`   |
| `0002-startos-providers-seeder.patch`    | Skip boot-time Docker fixers; seed only the bundled apps and Ollama             |
| `0003-startos-remove-depot-updates.patch` | Remove the Supply Depot, Dozzle, and the self-update jobs and UI              |
| `0004-startos-disk-gpu-benchmark.patch`  | Write disk info and run the benchmark locally; GPU is the Ollama package's job  |
| `0007-startos-ollama.patch`              | Take Ollama from the package's bridge address; hide the remote-host setting     |
| `0008-startos-boot-races.patch`          | Resolve the logger at boot; tolerate only a late ioredis close after `db:seed`     |
| `0009-startos-path-links.patch`          | Point each bundled app's tile at its path on the address the admin is browsing from |

Every app listens on `127.0.0.1` only. The one exception is the `proxy` daemon, an nginx reverse proxy that takes the gated port and routes each path to its app.

| Subcontainer    | Image                       | Purpose                                                                         |
| --------------- | --------------------------- | ------------------------------------------------------------------------------- |
| `proxy-sub`     | `ghcr.io/gchq/cyberchef`    | Reverse proxy on 8080 (all interfaces) and Kolibri's content origin on 8311     |
| `nomad-sub`     | this package's Dockerfile   | The Command Center on 8081, and the one-shot that seeds the Kiwix library       |
| `mysql-sub`     | `mysql`                     | The database on 3306                                                            |
| `redis-sub`     | `redis`                     | The queue and cache on 6379                                                     |
| `qdrant-sub`    | `qdrant/qdrant`             | Embeddings for the knowledge base on 6333/6334                                  |
| `kiwix-sub`     | `ghcr.io/kiwix/kiwix-serve` | Offline library on 8090, under `/library`                                       |
| `kolibri-sub`   | `learningequality/kolibri`  | Courses on 8310 under `/education/`, and its content server on 8311             |
| `flatnotes-sub` | `dullage/flatnotes`         | Notes on 8200, under `/notes`                                                   |
| `cyberchef-sub` | `ghcr.io/gchq/cyberchef`    | Data tools on 8100, under `/tools/`                                             |

The CyberChef image is already nginx on Alpine, so it doubles as the reverse proxy and adds no image. `assets/proxy.conf` is the proxy's routing and `assets/cyberchef.conf` serves CyberChef's static build under `/tools/`. The proxy's listener for Kolibri's content origin is written at start on the container's own IP, because Kolibri holds the same port on loopback. The other apps run their images unmodified, set to their path by their own options.

## Volume and Data Layout

Four volumes. The `content` volume is the only one not backed up.

| Volume    | Mount point                          | Holds                                                                  |
| --------- | ------------------------------------ | ---------------------------------------------------------------------- |
| `main`    | `/app/storage` (Command Center)      | Settings, notes, knowledge-base uploads, Qdrant, the Kolibri home, logs |
| `content` | `/app/storage/zim`, `/app/storage/maps`, `/data` (Kiwix) | ZIM libraries and map extracts                    |
| `db`      | `/var/lib/mysql` (MySQL)             | The database                                                           |
| `startos` | `/etc/nginx/auth` (proxy, read-only; `nginx/` only) | `store.json` with the generated secrets, and `nginx/htpasswd` |

## File Models

`store.json` on the `startos` volume is the only model. It holds `appKey`, `mysqlRootPassword`, `mysqlPassword`, and `uiPassword`.

`nginx/htpasswd` on the same volume has no model. Init rewrites it from `uiPassword` whenever that changes, and the proxy re-reads it on every request, so a rotation reaches the proxy without a restart. A hand edit lasts only until the next init. It is empty while no password is set, which makes the proxy refuse every client off loopback.

The first three are generated by init whenever they are empty, which is what a fresh install needs. A `store.json` lost while the database survives is not healed: MySQL applies its password only to a new data directory, so regenerated passwords no longer match the existing database, and a restore from backup is the fix. `uiPassword` is generated only by the Set Web UI Password action. Init never overwrites a value that exists, so a hand edit survives unless that key was emptied; writing one yourself must use the same character set and length the package generates.

## Dependencies

One optional dependency, **Ollama**, `kind: running` with its `primary` health check, enabled only while `useOllama` in `store.json` is true (set by the **AI Assistant** action). While enabled, its bridge address is resolved in `main.ts` and passed to the Command Center as `NOMAD_OLLAMA_URL`; while disabled nothing is passed, whether or not Ollama is installed, and the AI assistant reports itself unavailable. No package volume is mounted.

## Network Access and Interfaces

Two bindings. The five apps share one, each at its own path, behind one StartOS basic-auth gate, so one login in the browser covers all of them. Until a password is set the gate admits nobody.

| Interface           | Id            | Type | Port | Path          | Gated |
| ------------------- | ------------- | ---- | ---- | ------------- | ----- |
| Web UI              | `ui`          | ui   | 8080 | `/`           | yes   |
| Information Library | `kiwix`       | ui   | 8080 | `/library/`   | yes   |
| Education Platform  | `kolibri`     | ui   | 8080 | `/education/` | yes   |
| Notes               | `notes`       | ui   | 8080 | `/notes/`     | yes   |
| Data Tools          | `cyberchef`   | ui   | 8080 | `/tools/`     | yes   |
| Kolibri Content     | `kolibri-zip` | api  | 8311 | `/`           | no    |

Kolibri Content is the separate origin Kolibri loads HTML5 apps and interactive content from, in a sandboxed iframe. Kolibri builds that origin from the page's hostname and port 8311, so the binding asks for 8311 as its external port. StartOS gives 8311 to the HTTPS address, which is the one it serves by default. A plain-HTTP address, if you enable one, gets a different port, so interactive content does not load from it. The binding is **not gated**: the browser cannot reuse the main login on another origin, and a password challenge inside the iframe breaks the content. It serves only Kolibri's sandbox page and downloaded course files, never accounts or progress. The interface is not meant to be opened directly.

MySQL, Redis, Qdrant and every app listen on loopback only. The proxy is the one listener on the container's bridge address, and it checks the same credential itself for every client except loopback. Another service on the server that dials the container directly therefore still needs the password, and reaches nothing without it except Kolibri's content files. MySQL runs with `--mysqlx=OFF` so the X Plugin does not listen on the bridge.

MySQL, Redis and Qdrant are loopback listeners and publish no interface (MySQL runs with `--mysqlx=OFF` so the X Plugin does not listen on the bridge).

## Installation and First-Run Flow

A fresh install raises a critical task to set the web UI password; the service does not start until the action has run. After that the Command Center's entrypoint runs its database migrations and seeds the catalog, then serves the UI. No content is preloaded — the library starts empty with a valid empty Kiwix catalog.

The easy-setup wizard is available from the Command Center and is the intended path for choosing the first content collections.

## Actions

**Set Web UI Password** / **Reset Web UI Password** (one action whose name changes with state) — run it from the critical task on first install, or later to rotate the credential. It replaces `uiPassword` in `store.json`, so every interface starts challenging the new password immediately; browsers cache the old one, so a private window is the quickest way to see the change. It takes a moment and does not interrupt a running service beyond a proxy reconfiguration. Running it again is safe and always replaces the previous value; the new password is displayed once.

**AI Assistant** — a toggle, **Use Ollama**, stored as `useOllama` in `store.json` (default off). Turning it on enables the Ollama dependency, so StartOS shows Ollama as a dependency to install and keep running (an unmet one is flagged, not enforced: NOMAD still starts, with the AI pages unavailable); saving restarts NOMAD. Turning it off drops the dependency and `NOMAD_OLLAMA_URL`.

## Tasks

One task is created, the critical Set Web UI Password task, raised whenever `uiPassword` is empty. Running the action clears it. It returns if the password is cleared again.

No dependency tasks are created; with **Use Ollama** on, a missing or stopped Ollama is reported through the dependency itself.

## Health Checks

Each daemon has one check. A failure means that daemon is not answering, not that the service is merely slow — the first place to look is the service log for the failing daemon.

| Daemon  | What it probes                                    | Notes                                                     |
| ------- | ------------------------------------------------- | --------------------------------------------------------- |
| `mysql` | `SELECT 1` as `nomad_user` over TCP               | Internal only; a failure also blocks the Command Center    |
| `redis` | `redis-cli ping`                                  | Internal only                                              |
| `qdrant` | `GET /readyz`                                    | Internal only                                              |
| `proxy` | the gated port is listening                       | Internal only; a failure takes every interface down        |
| `nomad` | `GET /api/health` through the proxy               | Five-minute grace period while the first-start migrations run |
| apps    | each app's own path, on its loopback port         | Any HTTP response passes; the four app tiles depend on this |

If `nomad` fails after the grace period while the apps are green, check the proxy's log first, then the entrypoint's migration or seed lines. If an app fails, its own log gives the cause.

## Backups and Restore

The `main`, `db` and `startos` volumes are copied wholesale with the service stopped. MySQL's data directory is copied rather than dumped — InnoDB recovers from the copy as it would after a power loss — so the database, its accounts and the generated secrets that match them come back together, along with settings, notes, Kolibri progress, knowledge-base uploads and embeddings.

The `content` volume is deliberately excluded — it is large and re-downloadable from the Command Center. A restored instance therefore starts with an empty library and maps until content is downloaded again, while the catalog, notes and AI knowledge base are intact. Ollama is not part of the backup; install it before or after a restore, and its models are re-downloaded through its own package.

## Limitations and Differences

1. **The Supply Depot is removed.** The bundled apps are fixed; there is no in-app install of extra containers and no custom-container support.
2. **There is no Dozzle log viewer.** Use the StartOS service log.
3. **Updates and start/stop come from StartOS.** In-app update buttons, auto-update schedules and the updater worker are gone; the update page retains only the content-update sections.
4. **Legacy Kolibri and Translate are not present.**
5. **GPU passthrough is not configured here.** Install the Ollama package; its package owns detection and device access.
6. **AI needs Ollama.** The AI settings pages work only with **Use Ollama** on and the Ollama package running.
7. **Downloaded content is not backed up**, and it can be many gigabytes; watch the disk usage on the System page.
8. **The benchmark leaderboard submission only accepts a run made entirely on this box.** A remote AI host blocks submission until it is cleared.
9. **Kolibri's HTML5 apps do not load from a plain-HTTP address.** Kolibri puts its content origin on port 8311, which StartOS gives to the HTTPS address alone. Exercises that render in the page itself are unaffected.

---

## Quick Reference for AI Consumers

```yaml
package_id: project-nomad
image: built from the root Dockerfile (requested image id: nomad)
architectures:
  - x86_64
  - aarch64
subcontainers:
  - proxy-sub
  - nomad-sub # Command Center + kiwix-library oneshot
  - mysql-sub
  - redis-sub
  - qdrant-sub
  - kiwix-sub
  - kolibri-sub
  - flatnotes-sub
  - cyberchef-sub
volumes:
  main: /app/storage # plus content subpaths in nomad-sub
  content: /app/storage/zim, /app/storage/maps, /data
  db: /var/lib/mysql
  startos: unmounted; store.json
file_models:
  - startos/store.json
startos_managed_env_vars:
  - NOMAD_RUNTIME
  - APP_KEY
  - DB_PASSWORD
  - NOMAD_OLLAMA_URL # only while useOllama is on
dependencies:
  - ollama # optional (enabled by useOllama), running, health check primary
interfaces:
  ui: { type: ui, port: 8080 }
  kiwix: { type: ui, port: 8080 } # path /library/
  kolibri: { type: ui, port: 8080 } # path /education/
  notes: { type: ui, port: 8080 } # path /notes/
  cyberchef: { type: ui, port: 8080 } # path /tools/
  kolibri-zip: { type: api, port: 8311 } # ungated
actions:
  - set-password
tasks:
  - { action: set-password, severity: critical }
health_checks:
  - mysql
  - redis
  - qdrant
  - nomad
  - kiwix
  - kolibri
  - flatnotes
  - cyberchef
```
