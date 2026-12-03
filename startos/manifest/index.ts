import { setupManifest } from '@start9labs/start-sdk'
import { long, short } from './i18n'

const arch: ['x86_64', 'aarch64'] = ['x86_64', 'aarch64']

export const manifest = setupManifest({
  id: 'project-nomad',
  title: 'Project NOMAD',
  license: 'Apache-2.0',
  packageRepo: 'https://github.com/Start9-Community/project-nomad-startos',
  // StartOS 0.4.3 rejects cross-origin writes at the Basic-auth gate.
  osVersion: '0.4.3',
  upstreamRepo: 'https://github.com/Crosstalk-Solutions/project-nomad',
  marketingUrl: 'https://www.projectnomad.us/',
  donationUrl: null,
  description: { short, long },
  volumes: ['main', 'content', 'db', 'startos'],
  images: {
    nomad: {
      source: { dockerBuild: { buildArgs: { VERSION: '1.35.2' } } },
      arch,
    },
    mysql: {
      source: { dockerTag: 'mysql:8.0' },
      arch,
    },
    redis: {
      source: { dockerTag: 'redis:7-alpine' },
      arch,
    },
    qdrant: {
      source: { dockerTag: 'qdrant/qdrant:v1.16' },
      arch,
    },
    kiwix: {
      source: { dockerTag: 'ghcr.io/kiwix/kiwix-serve:3.8.1' },
      arch,
    },
    kolibri: {
      source: { dockerTag: 'learningequality/kolibri:0.19.4' },
      arch,
    },
    flatnotes: {
      source: { dockerTag: 'dullage/flatnotes:v5.5.4' },
      arch,
    },
    cyberchef: {
      source: { dockerTag: 'ghcr.io/gchq/cyberchef:10.24.0' },
      arch,
    },
  },
})
