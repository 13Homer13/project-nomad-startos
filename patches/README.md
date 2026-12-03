# patches

Every change to upstream Project NOMAD lives here as a numbered patch — the submodule is
never edited or forked.

- Name: `NNNN-short-name.patch`, four digits, e.g. `0002-docker-backend.patch`.
- Numbers are never reused; a superseded patch is deleted, not edited.
- Generate from the submodule with `git format-patch` or `git diff > patches/NNNN-name.patch`.
- Applied in numeric order by the `patched` stage of the root `Dockerfile`, with
  `git apply` against the repo root, before the build stages run.
- Patched behavior is gated on `NOMAD_RUNTIME=startos` so upstream behavior is untouched.

## Retirement conditions

| Patch | Drop it when |
| ----- | ------------ |
| 0001 | Never: the Docker-free backend is the whole point of the StartOS runtime. |
| 0002 | Upstream can skip its boot-time Docker fixers and seed a fixed app list without Docker. |
| 0003 | Upstream makes the Supply Depot, Dozzle and self-update jobs optional. |
| 0004 | Upstream can read disk info and run the benchmark without Docker. |
| 0007 | Upstream accepts an externally supplied Ollama URL that outranks the saved remote URL. |
| 0008 | Under `NOMAD_RUNTIME=startos`: `version_check_provider` resolves the logger from the container, and `install/entrypoint.sh` tolerates only a late ioredis "Connection is closed" after `db:seed`. |
| 0009 | Upstream's seeder lets a runtime set each bundled app's `ui_location`. |

`0005` was removed: it only relaxed a session-cookie flag, and no session middleware is enabled upstream. `0006` was removed: path `ui_location`s (0009) give relative links that open on the admin's own address.
