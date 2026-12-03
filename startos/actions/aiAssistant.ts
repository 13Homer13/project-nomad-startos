import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { sdk } from '../sdk'

const { InputSpec, Value } = sdk

const inputSpec = InputSpec.of({
  useOllama: Value.toggle({
    name: i18n('Use Ollama'),
    description: i18n(
      'On: the AI assistant and knowledge base use the Ollama package, and StartOS lists it as a dependency to install and keep running. Off: the AI pages report the assistant as unavailable, whether or not Ollama is installed.',
    ),
    default: false,
  }),
})

export const aiAssistant = sdk.Action.withInput(
  'ai-assistant',
  async () => ({
    name: i18n('AI Assistant'),
    description: i18n(
      'Turn the local AI assistant on or off. It runs on the Ollama package. Saving restarts Project NOMAD if it is running.',
    ),
    warning: null,
    allowedStatuses: 'any',
    group: null,
    visibility: 'enabled',
  }),
  inputSpec,
  async () => ({
    useOllama: (await storeJson.read((s) => s.useOllama).once()) ?? false,
  }),
  async ({ effects, input }) => {
    await storeJson.merge(effects, { useOllama: input.useOllama })
  },
)
