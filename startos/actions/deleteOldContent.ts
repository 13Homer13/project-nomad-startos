import type { T } from '@start9labs/start-sdk'
import {
  contentRoot,
  ContentStorageError,
  deleteServerContent,
  formatGB,
  listContent,
  listFiles,
  requireVolume,
  serverContent,
  withVolume,
} from '../contentFiles'
import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { sdk } from '../sdk'

const { InputSpec, Value } = sdk

const unavailable = () =>
  i18n(
    'Available once the library and maps are on a shared volume and any copy has finished.',
  )

/** The content on this server, and how much of it the volume does not have. */
const oldContent = async (effects: T.Effects) => {
  const store = await storeJson.read().once()
  if (!store?.contentVolume || store.copyFrom)
    throw new ContentStorageError(unavailable())
  const id = store.contentVolume
  const grant = requireVolume(
    await sdk.getSharedVolumes(effects).once(),
    id,
    'write',
  )
  return withVolume(effects, grant, async (root) => {
    const onVolume = await listContent(contentRoot(id, root))
    let bytes = 0
    for (const { allocated } of (await listFiles(serverContent)).values())
      bytes += allocated
    const missing = [...(await listContent(serverContent))].filter(
      ([path, { size }]) => onVolume.get(path)?.size !== size,
    ).length
    return { bytes, missing }
  })
}

const inputSpec = InputSpec.of({
  files: Value.dynamicMultiselect(async ({ effects }) => {
    const { bytes, missing } = await oldContent(effects)
    const values: Record<string, string> = {}
    if (bytes > 0)
      values.all = i18n('Library and maps on this server · ${size} GB', {
        size: formatGB(bytes),
      })
    return {
      name: i18n('Files to delete'),
      description:
        bytes > 0
          ? null
          : i18n('There is no library or map content on this server.'),
      warning:
        missing > 0
          ? i18n(
              'Files on this server that the shared volume does not have: ${count}. They will be lost.',
              { count: missing },
            )
          : null,
      default: [],
      values,
      minLength: 1,
    }
  }),
})

export const deleteOldContent = sdk.Action.withInput(
  'delete-old-content',

  async ({ effects }) => {
    const inUse = await storeJson
      .read((s) => !!s.contentVolume && !s.copyFrom)
      .const(effects)
    return {
      name: i18n('Delete Old Content'),
      description: i18n(
        'Free space on this server by deleting the library and maps left there after a move to a shared volume. The files on the shared volume stay.',
      ),
      warning: i18n('The files are deleted permanently.'),
      allowedStatuses: 'any',
      group: null,
      visibility: inUse ? 'enabled' : { disabled: unavailable() },
    }
  },

  inputSpec,

  async ({ effects }) => {},

  async ({ effects, input }) => {
    if (!input.files.includes('all')) return null
    // Throws unless the volume in use is there.
    const { bytes } = await oldContent(effects)
    await deleteServerContent()
    return {
      version: '1' as const,
      title: i18n('Old Content Deleted'),
      message: i18n('Freed ${size} GB on this server.', {
        size: formatGB(bytes),
      }),
      result: null,
    }
  },
)
