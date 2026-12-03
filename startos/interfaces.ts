import { storeJson } from './fileModels/store.json'
import { i18n } from './i18n'
import { sdk } from './sdk'
import {
  cyberchef as toolsApp,
  flatnotes as notesApp,
  kiwix as libraryApp,
  kiwixHostId,
  kiwixInterfaceId,
  kolibri as educationApp,
  kolibriZipPort,
  uiHostId,
  uiPort,
  uiUsername,
} from './utils'

export const setInterfaces = sdk.setupInterfaces(async ({ effects }) => {
  // Always gated: with no password stored the list is empty and admits nobody,
  // so a store.json that loses uiPassword locks the address instead of opening it.
  const password = await storeJson.read((s) => s.uiPassword).const(effects)
  const auth = {
    type: 'basic' as const,
    credentials: password ? [{ username: uiUsername, password }] : [],
    realm: null,
  }

  const bindGated = (hostId: string, port: number) =>
    sdk.MultiHost.of(effects, hostId).bindPort(port, {
      protocol: 'http',
      preferredExternalPort: port,
      addSsl: { preferredExternalPort: port },
      proxy: { auth },
    })
  const uiOrigin = await bindGated(uiHostId, uiPort)
  const libraryOrigin = await bindGated(kiwixHostId, libraryApp.port)

  const ui = sdk.createInterface(effects, {
    name: i18n('Web UI'),
    id: 'ui',
    description: i18n('The web interface of Project NOMAD'),
    type: 'ui',
    masked: false,
    schemeOverride: null,
    username: null,
    path: '',
    query: {},
  })

  const library = sdk.createInterface(effects, {
    name: i18n('Information Library'),
    id: kiwixInterfaceId,
    description: i18n(
      'Offline Wikipedia, medical references, how-to guides and ebooks.',
    ),
    type: 'ui',
    masked: false,
    schemeOverride: null,
    username: null,
    path: libraryApp.path,
    query: {},
  })

  const kolibri = sdk.createInterface(effects, {
    name: i18n('Education Platform'),
    id: 'kolibri',
    description: i18n('Khan Academy courses with progress tracking.'),
    type: 'ui',
    masked: false,
    schemeOverride: null,
    username: null,
    path: educationApp.path,
    query: {},
  })

  const notes = sdk.createInterface(effects, {
    name: i18n('Notes'),
    id: 'notes',
    description: i18n('Local note-taking with Markdown.'),
    type: 'ui',
    masked: false,
    schemeOverride: null,
    username: null,
    path: notesApp.path,
    query: {},
  })

  const cyberchef = sdk.createInterface(effects, {
    name: i18n('Data Tools'),
    id: 'cyberchef',
    description: i18n('Data encoding, encryption and analysis tools.'),
    type: 'ui',
    masked: false,
    schemeOverride: null,
    username: null,
    path: toolsApp.path,
    query: {},
  })

  const receipts = [
    await uiOrigin.export([ui, kolibri, notes, cyberchef]),
    await libraryOrigin.export([library]),
  ]

  // Kolibri derives its content origin from this port, so the external port must match it.
  // Ungated: a challenge inside the sandboxed iframe breaks HTML5 apps, and it serves only
  // the sandbox page and downloaded course files.
  const zipOrigin = await sdk.MultiHost.of(
    effects,
    'kolibri-zip-multi',
  ).bindPort(kolibriZipPort, {
    protocol: 'http',
    preferredExternalPort: kolibriZipPort,
    addSsl: { preferredExternalPort: kolibriZipPort },
  })
  receipts.push(
    await zipOrigin.export([
      sdk.createInterface(effects, {
        name: i18n('Kolibri Content'),
        id: 'kolibri-zip',
        description: i18n(
          'Interactive course content served by Kolibri. Opened inside the Education Platform.',
        ),
        type: 'api',
        masked: false,
        schemeOverride: null,
        username: null,
        path: '',
        query: {},
      }),
    ]),
  )

  return receipts
})
