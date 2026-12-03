import { mkdir, writeFile } from 'node:fs/promises'
import { setPassword } from '../actions/setPassword'
import { storeJson } from '../fileModels/store.json'
import { i18n } from '../i18n'
import { sdk } from '../sdk'
import { uiUsername } from '../utils'

export const watchPassword = sdk.setupOnInit(async (effects) => {
  const password = await storeJson.read((s) => s.uiPassword).const(effects)

  // The proxy re-checks the gate's credential for clients off loopback; nginx re-reads this
  // on every request, so a rotation needs no restart. Empty admits nobody.
  await mkdir(sdk.volumes.startos.subpath('nginx'), { recursive: true })
  await writeFile(
    sdk.volumes.startos.subpath('nginx/htpasswd'),
    password ? `${uiUsername}:{PLAIN}${password}\n` : '',
  )

  if (!password) {
    await sdk.action.createOwnTask(effects, setPassword, 'critical', {
      reason: i18n('Set the web UI password before starting Project NOMAD'),
    })
  }
})
