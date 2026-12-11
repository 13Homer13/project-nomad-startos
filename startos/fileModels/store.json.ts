import { FileHelper, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'

const shape = z.looseObject({
  appKey: z.string().optional().catch(undefined),
  mysqlRootPassword: z.string().optional().catch(undefined),
  mysqlPassword: z.string().optional().catch(undefined),
  uiPassword: z.string().optional().catch(undefined),
  useOllama: z.boolean().catch(false),
  // The shared volume that holds the library and maps; null keeps them on content.
  contentVolume: z.string().nullable().catch(null),
  // The location still to copy them from: 'server' or a shared volume.
  copyFrom: z.string().nullable().catch(null),
})

export const storeJson = FileHelper.json(
  { base: sdk.volumes.startos, subpath: 'store.json' },
  shape,
)
