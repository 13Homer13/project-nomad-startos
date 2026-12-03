import { FileHelper, z } from '@start9labs/start-sdk'
import { sdk } from '../sdk'

const shape = z.looseObject({
  appKey: z.string().optional().catch(undefined),
  mysqlRootPassword: z.string().optional().catch(undefined),
  mysqlPassword: z.string().optional().catch(undefined),
  uiPassword: z.string().optional().catch(undefined),
  useOllama: z.boolean().catch(false),
})

export const storeJson = FileHelper.json(
  { base: sdk.volumes.startos, subpath: 'store.json' },
  shape,
)
