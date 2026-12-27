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

| Patch | Drop it when                                                                                                                                                                                      |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0001  | Never: the Docker-free backend is the whole point of the StartOS runtime.                                                                                                                         |
| 0002  | Upstream can skip its boot-time Docker fixers and seed a fixed app list without Docker, while still rebuilding a missing Kiwix library XML.                                                       |
| 0003  | Upstream makes the Supply Depot, Dozzle and self-update jobs optional.                                                                                                                            |
| 0004  | Upstream can read disk info and run the benchmark without Docker.                                                                                                                                 |
| 0008  | Under `NOMAD_RUNTIME=startos`: `version_check_provider` resolves the logger from the container, and `install/entrypoint.sh` tolerates only a late ioredis "Connection is closed" after `db:seed`. |
| 0010  | Upstream accepts a runtime app catalog and resolves and probes its managed Ollama endpoint without falling back to a remote server.                                                               |

`0005` was removed: no session middleware is enabled upstream. `0006` was replaced by path links. `0010` supersedes the Ollama URL override and static path table.
