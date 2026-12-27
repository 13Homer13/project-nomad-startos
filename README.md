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

| Patch                                     | Purpose                                                                                                   |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `0001-startos-service-backend.patch`      | Docker-free service backend: fixed ports, HTTP status probing, no `dockerode`                             |
| `0002-startos-providers-seeder.patch`     | Skip boot-time Docker fixers; seed only the bundled apps and Ollama; rebuild a missing Kiwix library list |
| `0003-startos-remove-depot-updates.patch` | Remove the Supply Depot, Dozzle, and the self-update jobs and UI                                          |
| `0004-startos-disk-gpu-benchmark.patch`   | Write disk info and run the benchmark locally; GPU is the Ollama package's job                            |
| `0008-startos-boot-races.patch`           | Resolve the logger at boot; tolerate only a late ioredis close after `db:seed`                            |
| `0010-startos-app-endpoints.patch`        | Use the package's app routes and probe the Ollama dependency without a remote fallback                    |

Every app listens on `127.0.0.1` only. The `proxy` daemon is the only one that listens on the container's bridge address.

| Subcontainer    | Image                       | Purpose                                                                          |
| --------------- | --------------------------- | -------------------------------------------------------------------------------- |
| `proxy-sub`     | `ghcr.io/gchq/cyberchef`    | Reverse proxy for the main UI (8080), library (8090), and Kolibri content (8311) |
| `nomad-sub`     | this package's Dockerfile   | The Command Center on 8081, and the one-shot that seeds the Kiwix library        |
| `mysql-sub`     | `mysql`                     | The database on 3306                                                             |
| `redis-sub`     | `redis`                     | The queue and cache on 6379                                                      |
| `qdrant-sub`    | `qdrant/qdrant`             | Embeddings for the knowledge base on 6333/6334                                   |
| `kiwix-sub`     | `ghcr.io/kiwix/kiwix-serve` | Offline library on 8090, under `/library`                                        |
| `kolibri-sub`   | `learningequality/kolibri`  | Courses on 8310 under `/education/`, and its content server on 8311              |
| `flatnotes-sub` | `dullage/flatnotes`         | Notes on 8200, under `/notes`                                                    |
| `cyberchef-sub` | `ghcr.io/gchq/cyberchef`    | Data tools on 8100, under `/tools/`                                              |

The CyberChef image doubles as the nginx reverse proxy without adding another image. `startos/utils.ts` defines the apps' ports and paths and uses them to generate both nginx configs. Kiwix and Kolibri content each use the same port for the proxy on the container IP and the app on loopback.

The library's dark-mode files ship in the Command Center image. `startos/main.ts` writes them to `/etc/kiwix-theme` in `kiwix-sub` on every start, not to the ZIM folder where upstream keeps them, so they never mix with library content.

## Volume and Data Layout

Four volumes. The `content` volume is the only one not backed up, and two rebuildable folders in `main` are left out too (see [Backups and Restore](#backups-and-restore)).

| Volume    | Mount point                                              | Holds                                                                   |
| --------- | -------------------------------------------------------- | ----------------------------------------------------------------------- |
| `main`    | `/app/storage` (Command Center)                          | Settings, notes, knowledge-base uploads, Qdrant, the Kolibri home, logs |
| `content` | `/app/storage/zim`, `/app/storage/maps`, `/data` (Kiwix) | ZIM libraries and map extracts                                          |
| `db`      | `/var/lib/mysql` (MySQL)                                 | The database                                                            |
| `startos` | `/etc/nginx/auth` (proxy, read-only; `nginx/` only)      | `store.json` with the generated secrets, and `nginx/htpasswd`           |

**Shared volume.** The manifest declares `sharedVolumes: true`. When **Content Storage** names a volume, its `project-nomad/zim/` and `project-nomad/maps/` folders replace `content` at the mount points above, so new downloads land there. Everything else stays where it was. Grants are read only while a volume is in use; from then on, any change to a volume granted to NOMAD restarts it. One folder must not serve two NOMAD installs: both write the same Kiwix library list, and a content update on one deletes files the other uses.

## File Models

`store.json` on the `startos` volume is the only model. It holds `appKey`, `mysqlRootPassword`, `mysqlPassword`, `uiPassword`, `useOllama`, `contentVolume` (the shared volume in use, or `null` for `content`) and `copyFrom` (the location a copy is still reading from: `server`, a shared volume, or `null`).

`nginx/htpasswd` on the same volume has no model. Init rewrites it from `uiPassword` whenever that changes, and the proxy re-reads it on every request, so a rotation reaches the proxy without a restart. A hand edit lasts only until the next init. It is empty while no password is set, which closes the gated listeners to clients off loopback.

The first three are generated by init whenever they are empty, which is what a fresh install needs. A `store.json` lost while the database survives is not healed: MySQL applies its password only to a new data directory, so regenerated passwords no longer match the existing database, and a restore from backup is the fix. `uiPassword` is generated only by the Set Web UI Password action. Init never overwrites a value that exists, so a hand edit survives unless that key was emptied; writing one yourself must use the same character set and length the package generates.

## Dependencies

One optional dependency, **Ollama**, `kind: running` with its `primary` health check, enabled only while `useOllama` in `store.json` is true (set by the **AI Assistant** action). While enabled, its bridge address is resolved in `main.ts` and passed to the Command Center as `NOMAD_OLLAMA_URL`; while disabled the AI assistant has no endpoint. NOMAD does not use a custom or saved remote model server on StartOS. It treats this Ollama as its own rather than as upstream's shared "remote server", so upstream's **Manage models on the remote server** switch does not apply: NOMAD downloads the knowledge base's embedding model when it is missing, can delete models from its **AI settings**, and unloads other loaded chat models when the chat model changes. Other services that use the same Ollama are affected by all three. An Ollama dependency that stops responding remains installed in the Command Center but is shown as stopped. No Ollama volume is mounted.

## Network Access and Interfaces

The Command Center, Education Platform, Notes, and Data Tools share one StartOS basic-auth gate. The Information Library uses the same password on a separate origin so scripts from ZIM archives cannot run as the other apps. The browser asks separately for the library. Until a password is set neither gate admits anyone.

| Interface           | Id            | Type | Port | Path          | Gated |
| ------------------- | ------------- | ---- | ---- | ------------- | ----- |
| Web UI              | `ui`          | ui   | 8080 | `/`           | yes   |
| Information Library | `kiwix`       | ui   | 8090 | `/library/`   | yes   |
| Education Platform  | `kolibri`     | ui   | 8080 | `/education/` | yes   |
| Notes               | `notes`       | ui   | 8080 | `/notes/`     | yes   |
| Data Tools          | `cyberchef`   | ui   | 8080 | `/tools/`     | yes   |
| Kolibri Content     | `kolibri-zip` | api  | 8311 | `/`           | no    |

All three bindings share one StartOS host. Add a custom domain once, then enable it on each public binding you intend to use. The Information Library tile redirects to the library interface on the same hostname and scheme, using its assigned external port. If that address is not enabled, open the library from StartOS instead. The Command Center's **Search all books** opens `/library/search` on its own origin, and the proxy redirects it there the same way.

Kolibri Content serves only Kolibri's sandbox page and downloaded course files. The browser loads them from the page's hostname on port 8311, so enable its HTTPS address at that port on any hostname you use for interactive lessons. The binding is **not gated**: a password challenge inside the sandboxed iframe breaks the content. It is not meant to be opened directly.

The proxy also checks the password on the gated listeners for connections off loopback, including direct requests from other packages. The main listener additionally rejects a browser write or upgrade whose `Origin` is not its own, because the StartOS builds that admit this package do not all check origin at their own gate. The Command Center also refuses cross-site writes itself. Safe reads, and clients that send no browser origin headers, pass. MySQL, Redis and Qdrant publish no interface. MySQL runs with `--mysqlx=OFF` so the X Plugin does not listen on the bridge.

## Installation and First-Run Flow

A fresh install raises a critical task to set the web UI password; the service does not start until the action has run. After that the Command Center's entrypoint runs its database migrations and seeds the catalog, then serves the UI. No content is preloaded — the library starts empty with a valid empty Kiwix catalog.

The easy-setup wizard is available from the Command Center and is the intended path for choosing the first content collections.

## Actions

**Set Web UI Password** / **Reset Web UI Password** (one action whose name changes with state) — run it from the critical task on first install, or later to rotate the credential. It replaces `uiPassword` in `store.json`, so both gated addresses start challenging the new password; browsers cache the old one, so a private window is the quickest way to see the change. It takes a moment and does not interrupt a running service beyond a proxy reconfiguration. Running it again is safe and always replaces the previous value; the new password is displayed once.

**AI Assistant** — a toggle, **Use Ollama**, stored as `useOllama` in `store.json` (default off). Turning it on enables the Ollama dependency, so StartOS shows Ollama as a dependency to install and keep running (an unmet one is flagged, not enforced: NOMAD still starts, with the AI pages unavailable); saving restarts NOMAD. Turning it off drops the dependency and `NOMAD_OLLAMA_URL`.

**Content Storage** (`content-storage`) — chooses where ZIM libraries and maps live: this server (`content`) or a shared volume granted read/write. With **Copy my files there** on, the next start copies them before the Command Center and library start; notes, courses and data tools keep running meanwhile. The copy skips unfinished downloads, reuses existing files with the same relative path and size, and stops at a conflicting destination entry without replacing it. After a restart it skips completed files and retries the unfinished file. To stop one, run the action again with the copy off. With the copy off, NOMAD shows only what the new location holds, and drops the missing files from its list of installed content. To add ZIM files by hand, put them in `project-nomad/zim/` and rescan the library in NOMAD.

**Delete Old Content** (`delete-old-content`) — frees the server's own copy while a shared volume is in use and no copy is pending. It checks that each completed file has a regular file of the same relative path and size on the volume before deleting the server's `zim/` and `maps/` contents, unfinished downloads included. If the volume is unusable or the check fails, it deletes nothing.

## Tasks

One task is created, the critical Set Web UI Password task, raised whenever `uiPassword` is empty. Running the action clears it. It returns if the password is cleared again.

No dependency tasks are created; with **Use Ollama** on, a missing or stopped Ollama is reported through the dependency itself.

## Health Checks

Each daemon has one check. A failure means that daemon is not answering, not that the service is merely slow — the first place to look is the service log for the failing daemon.

| Daemon   | What it probes                            | Notes                                                         |
| -------- | ----------------------------------------- | ------------------------------------------------------------- |
| `mysql`  | `SELECT 1` as `nomad_user` over TCP       | Internal only; a failure also blocks the Command Center       |
| `redis`  | `redis-cli ping`                          | Internal only                                                 |
| `qdrant` | `GET /readyz`                             | Internal only                                                 |
| `proxy`  | the gated port is listening               | Internal only; a failure takes every interface down           |
| `nomad`  | `GET /api/health` through the proxy       | Five-minute grace period while the first-start migrations run |
| apps     | each app's own path, on its loopback port | Any HTTP response passes; the four app tiles depend on this   |

**Content Storage** (`content-storage`) appears while a copy runs or reports why it cannot proceed, such as a conflicting file or insufficient space. It also reports a chosen shared volume that is no longer granted, is read-only, is unavailable, or cannot create the content folders. In all of these the Command Center and the library are not started, so nothing is downloaded to the server instead.

If `nomad` fails after the grace period while the apps are green, check the proxy's log first, then the entrypoint's migration or seed lines. If an app fails, its own log gives the cause.

## Backups and Restore

The `main`, `db` and `startos` volumes are copied with the service stopped. MySQL's data directory is copied rather than dumped — InnoDB recovers from the copy as it would after a power loss — so the database, its accounts and the generated secrets that match them come back together, along with settings, notes, Kolibri's database (users, facilities, progress, channel list) and knowledge-base uploads.

Two rebuildable parts of `main` are excluded:

- **`qdrant/`**, the knowledge base's vector store. MySQL retains the per-file ingest state. **Sync Storage** queues previously indexed files that are on disk but have no vectors. Installing or starting Ollama alone does not queue them. Later syncs skip files marked `failed` or `stalled`.
- **`kolibri-gen2/content/storage/`**, Kolibri's downloaded channel files. Its channel databases in `content/databases/` stay. Restore runs `kolibri manage scanforcontent --channel-import-mode=none` before Kolibri starts. This corrects the availability of missing files without importing or upgrading channels. A failed scan logs a warning and does not abort restore; missing resources can still appear playable until a scan succeeds.

Excluded paths are also removed from an existing backup target on the next backup, so a backup made by an older version shrinks too.

Content on a shared volume is not in the backup either. A restored shared volume has a new ID, so NOMAD waits with the **Content Storage** failure until a location is chosen.

The `content` volume is deliberately excluded — it is large and re-downloadable from the Command Center. A restored instance therefore starts with an empty library and maps until content is downloaded again, while the catalog, notes and the knowledge base's files and their indexing state are intact (its vectors are rebuilt as described above). Ollama is not part of the backup; install it before or after a restore, and its models are re-downloaded through its own package.

## Limitations and Differences

1. **The Supply Depot is removed.** The bundled apps are fixed; there is no in-app install of extra containers and no custom-container support.
2. **There is no Dozzle log viewer.** Use the StartOS service log.
3. **Updates and start/stop come from StartOS.** In-app update buttons, auto-update schedules and the updater worker are gone; the update page retains only the content-update sections.
4. **Legacy Kolibri and Translate are not present.**
5. **GPU passthrough is not configured here.** Install the Ollama package; its package owns detection and device access.
6. **AI needs Ollama.** The AI settings pages work only with **Use Ollama** on and the Ollama package running.
7. **Downloaded content is not backed up**, and it can be many gigabytes; watch the disk usage on the System page.
8. **Kolibri's HTML5 apps require the content origin on port 8311.** Use the HTTPS address. Exercises that render in the page itself are unaffected.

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
  - copy-sub # only while copying content
volumes:
  main: /app/storage # plus content subpaths in nomad-sub
  content: /app/storage/zim, /app/storage/maps, /data
  db: /var/lib/mysql
  startos: store.json; nginx/ mounted read-only at /etc/nginx/auth in proxy-sub
file_models:
  - startos/store.json
startos_managed_env_vars:
  - NOMAD_RUNTIME
  - APP_KEY
  - DB_PASSWORD
  - NOMAD_BUNDLED_APPS # routes from startos/utils.ts
  - NOMAD_OLLAMA_URL # only with Use Ollama enabled and a resolved bridge address
dependencies:
  - ollama # optional (enabled by useOllama), running, health check primary
interfaces:
  ui: { type: ui, port: 8080 }
  kiwix: { type: ui, port: 8090 } # path /library/; separate origin
  kolibri: { type: ui, port: 8080 } # path /education/
  notes: { type: ui, port: 8080 } # path /notes/
  cyberchef: { type: ui, port: 8080 } # path /tools/
  kolibri-zip: { type: api, port: 8311 } # ungated
actions:
  - set-password
  - ai-assistant
  - content-storage
  - delete-old-content # only while a shared volume is in use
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
  - content-storage # only while copying, or when the shared volume is unusable
```
