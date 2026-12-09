import { storeJson } from './fileModels/store.json'
import { i18n } from './i18n'
import { sdk } from './sdk'

const ollama = sdk.Dependency.optional('ollama', {
  description: i18n(
    'Optional: local AI chat and embeddings, turned on with the AI Assistant action.',
  ),
  metadata: {
    title: 'Ollama',
    icon: 'https://raw.githubusercontent.com/Start9Labs/ollama-startos/master/icon.svg',
  },
  versionRange: '>=0.31.2:2',
  kind: 'running',
  healthChecks: ['primary'],
  enabled: async ({ effects }) =>
    !!(await storeJson.read((s) => s.useOllama).const(effects)),
})

export const dependencies = sdk.Dependencies.of().addDependency(ollama)
