import { sdk } from '../sdk'
import { aiAssistant } from './aiAssistant'
import { setPassword } from './setPassword'

export const actions = sdk.Actions.of()
  .addAction(setPassword)
  .addAction(aiAssistant)
