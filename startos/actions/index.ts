import { sdk } from '../sdk'
import { aiAssistant } from './aiAssistant'
import { contentStorage } from './contentStorage'
import { deleteOldContent } from './deleteOldContent'
import { setPassword } from './setPassword'

export const actions = sdk.Actions.of()
  .addAction(setPassword)
  .addAction(aiAssistant)
  .addAction(contentStorage)
  .addAction(deleteOldContent)
