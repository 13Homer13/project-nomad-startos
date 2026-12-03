import { sdk } from './sdk'

// `content` (ZIM libraries and map extracts) is large and re-downloadable, so it is left out.
export const { createBackup, restoreInit } = sdk.setupBackups(async () =>
  sdk.Backups.ofVolumes('main', 'db', 'startos'),
)
