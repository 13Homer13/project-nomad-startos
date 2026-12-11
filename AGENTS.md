# AGENTS.md

This is a StartOS service-package repository — it builds a `.s9pk` for StartOS.

Develop it inside a StartOS packaging workspace created by `start-cli s9pk init-workspace`,
which provides the packaging guide and agent context one level up. If you're reading this in a
bare clone with no workspace, the full guide is at <https://docs.start9.com/packaging>.

## This repo

- **Define bundled app ports and paths in `startos/utils.ts`** — their keys must match upstream's `SERVICE_NAMES`.
- **Keep the seeder's `container_image` pins equal to the manifest `dockerTag`s** — a mismatch makes the Command Center report the wrong image.
- **`VERSION` is set twice** — `startos/versions/current.ts` and the `buildArgs` in `startos/manifest/index.ts`; the app reports the build arg.
- **Never edit `upstream-project/`** — change behavior with a numbered patch in `patches/`, regenerated from a clean copy of the submodule.
- **Run `npm ci` only in this repo**, never inside `upstream-project/admin`; a host `node_modules` there is kept out of the image by `.dockerignore` but dirties the submodule.
- **Mount only `zim` and `maps` from a shared volume, as essential mounts** — they sit inside `main` at `/app/storage`, so an optional mount that fails lets NOMAD download into `main`.
- **Delete the built `.s9pk` after changing only `patches/`** — `make` does not track that directory, so it returns the old package.
