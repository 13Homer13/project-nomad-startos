import { sdk } from './sdk'

// `content` (ZIM libraries and map extracts) is large and re-downloadable, so it is left out.
// So are two rebuildable parts of `main`: Qdrant's vector store (the knowledge base re-embeds
// from MySQL's ingest state on the next Sync) and Kolibri's downloaded channel files (Kolibri's
// own database, with users, facilities and progress, stays in).
export const { createBackup, restoreInit } = sdk.setupBackups(async () =>
  sdk.Backups.ofVolumes('db', 'startos')
    .addVolume('main', {
      backupOptions: {
        delete: true,
        exclude: ['/qdrant/', '/kolibri-gen2/content/storage/'],
      },
    })
    // Kolibri's database still marks the excluded files as available; re-check the disk so
    // their resources become unavailable (and can be re-imported) instead of failing to play.
    // Best effort: a failed scan must not fail the restore of everything else.
    .setPostRestore(async (effects) => {
      try {
        await sdk.SubContainer.withTemp(
          effects,
          { imageId: 'kolibri' },
          sdk.Mounts.of().mountVolume({
            volume: sdk.volumes.main,
            subpath: 'kolibri-gen2',
            mountpoint: '/kolibri',
            readonly: false,
          }),
          'kolibri-scan',
          async (sub) => {
            // The image's entrypoint sets Kolibri's node ID and drops to the `kolibri` user.
            await sub.execFail(
              ['/entrypoint.sh', 'kolibri', 'manage', 'scanforcontent'],
              { user: 'root', timeout: null },
            )
          },
        )
      } catch (e) {
        console.warn(
          'Kolibri scanforcontent failed after restore; restored lessons may still be listed:',
          e,
        )
      }
    }),
)
