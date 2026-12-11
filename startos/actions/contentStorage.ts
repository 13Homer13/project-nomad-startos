import { thisServer } from '../contentFiles'
import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { sdk } from '../sdk'

const { InputSpec, Value } = sdk

const inputSpec = InputSpec.of({
  location: Value.dynamicSelect(async ({ effects }) => {
    const grants = await sdk.getSharedVolumes(effects).once()
    return {
      name: i18n('Location'),
      description: i18n(
        'A shared volume appears here once you give Project NOMAD access to it under Shared Volumes in StartOS. It needs read/write access.',
      ),
      default: null,
      values: Object.fromEntries([
        [thisServer, i18n('This server')],
        ...grants.map(({ id, name, kind }) => [
          id,
          kind === 'network'
            ? i18n('Shared volume: ${volume} (network, may be slow)', {
                volume: name,
              })
            : i18n('Shared volume: ${volume}', { volume: name }),
        ]),
      ]),
      disabled: grants.filter((g) => g.readonly).map((g) => g.id),
    }
  }),
  copy: Value.toggle({
    name: i18n('Copy my files there'),
    description: i18n(
      'On: the library and maps you have are copied to the new location, and the originals stay where they are. The Command Center and library cannot be used until the copy is done. Off: Project NOMAD shows only what is already at the new location.',
    ),
    default: true,
  }),
})

export const contentStorage = sdk.Action.withInput(
  'content-storage',

  async ({ effects }) => ({
    name: i18n('Content Storage'),
    description: i18n(
      'Choose where Project NOMAD keeps its library and maps: on this server, or on a shared volume such as an attached drive.',
    ),
    warning: i18n(
      'A new location restarts Project NOMAD. Copying a large library can take hours.',
    ),
    allowedStatuses: 'any',
    group: null,
    visibility: 'enabled',
  }),

  inputSpec,

  async ({ effects }) => {
    const store = await storeJson.read().once()
    if (!store?.contentVolume) return { location: thisServer, copy: true }
    // A volume that is no longer granted is not on the list to preselect.
    const grants = await sdk.getSharedVolumes(effects).once()
    return grants.some((g) => g.id === store.contentVolume)
      ? { location: store.contentVolume, copy: true }
      : { copy: true }
  },

  async ({ effects, input }) => {
    if (input.location !== thisServer) {
      const grant = (await sdk.getSharedVolumes(effects).once()).find(
        (g) => g.id === input.location,
      )
      if (!grant || grant.readonly) {
        throw new Error(
          i18n(
            'Project NOMAD needs read/write access to that shared volume. Change its access under Shared Volumes in StartOS, then run this action again.',
          ),
        )
      }
    }
    await storeJson.update(effects, (store) => {
      if (!store)
        throw new Error(i18n('Missing generated secrets; restart the service.'))
      // While a copy is unfinished, the complete files are where it copies from.
      const complete = store.copyFrom ?? store.contentVolume ?? thisServer
      return {
        ...store,
        contentVolume: input.location === thisServer ? null : input.location,
        copyFrom: input.copy && complete !== input.location ? complete : null,
      }
    })
    return null
  },
)
