import { sdk } from './sdk'
import { kolibriHomeMount, qdrantStorageMount } from './utils'

// `content` (ZIM libraries and map extracts) is large and re-downloadable, so it is left out.
export const { createBackup, restoreInit } = sdk.setupBackups(async () =>
  sdk.Backups.ofVolumes('db', 'startos')
    .addVolume('main', {
      backupOptions: {
        delete: true,
        exclude: [
          `/${qdrantStorageMount.subpath}/`,
          `/${kolibriHomeMount.subpath}/content/storage/`,
        ],
      },
    })
    // Restore reconciles file availability without importing or upgrading channels.
    .setPostRestore(async (effects) => {
      try {
        await sdk.SubContainer.withTemp(
          effects,
          { imageId: 'kolibri' },
          sdk.Mounts.of().mountVolume(kolibriHomeMount),
          'kolibri-scan',
          async (sub) => {
            // The entrypoint loads the restored node ID.
            await sub.execFail(
              [
                '/entrypoint.sh',
                'kolibri',
                'manage',
                'scanforcontent',
                '--channel-import-mode=none',
              ],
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
