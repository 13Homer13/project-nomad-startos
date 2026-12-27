# Updating the upstream version

The Command Center is built from the `upstream-project/` submodule (Crosstalk-Solutions/project-nomad) with `patches/*.patch` applied; every other image is a pinned upstream image.

## Determining the upstream version

```sh
gh release view -R Crosstalk-Solutions/project-nomad --json tagName -q .tagName
```

The current pin is the submodule commit (`git -C upstream-project describe --tags`).

## Applying the bump

1. Move the submodule: `git -C upstream-project fetch --tags && git -C upstream-project checkout <tag>`.
2. Re-apply `patches/*.patch` in numeric order to a clean copy (`git archive` of the submodule) and fix any that no longer apply. Regenerate a patch rather than hand-editing it.
3. Compare upstream's seeder and compose image pins (`admin/database/seeders/service_seeder.ts`) with `images` in `startos/manifest/index.ts`, and keep them equal.
4. Check that `bundledApps` in `startos/utils.ts` still uses the upstream `SERVICE_NAMES`.
5. If upstream bumped `PMTILES_VERSION`, regenerate the per-arch SHA256s in the `Dockerfile`.
6. Check that `install/kiwix-theme/` still holds the files and folder named by `kiwixTheme` in `startos/utils.ts`.
7. Set the version in `startos/versions/current.ts` and the `VERSION` build arg in `startos/manifest/index.ts` to the new tag.
