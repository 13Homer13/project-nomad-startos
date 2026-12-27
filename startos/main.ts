import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  contentRoot,
  ContentStorageError,
  copyScript,
  formatGB,
  mountStorage,
  planCopy,
  prepareContentStorage,
  thisServer,
} from './contentFiles'
import { i18n } from './i18n'
import { storeJson } from './fileModels/store.json'
import { sdk } from './sdk'
import {
  appUrl,
  bundledApps,
  commandCenterPort,
  contentDirs,
  cyberchef,
  cyberchefConfig,
  flatnotes,
  kiwix,
  kiwixInterfaceId,
  kiwixLibraryFile,
  kiwixTheme,
  kolibri,
  kolibriHomeMount,
  kolibriZipPort,
  proxyConfig,
  qdrant,
  qdrantStorageMount,
  uiHostId,
  uiPort,
} from './utils'

export const main = sdk.setupMain(async ({ effects }) => {
  console.info(i18n('Starting Project NOMAD!'))

  // Narrow the read: a change to uiPassword must not restart every daemon.
  const store = await storeJson
    .read((s) => ({
      appKey: s.appKey,
      mysqlRootPassword: s.mysqlRootPassword,
      mysqlPassword: s.mysqlPassword,
      contentVolume: s.contentVolume,
      copyFrom: s.copyFrom,
    }))
    .const(effects)
  if (!store?.appKey || !store.mysqlRootPassword || !store.mysqlPassword) {
    throw new Error(i18n('Missing generated secrets; restart the service.'))
  }

  const { url, libraryUrls } = await sdk.host
    .getOwn(effects, uiHostId, (host) => {
      const bindings = host?.bindings
      const ui = bindings?.[uiPort]?.interfaces['ui']?.addressInfo
      const library = bindings?.[kiwix.port]?.interfaces[kiwixInterfaceId]
      const primary = ui?.nonLocal.hostnames[0] ?? ui?.hostnames[0]
      return {
        url: ui && primary ? ui.toUrl(primary) : '',
        libraryUrls: library?.addressInfo.nonLocal.format() ?? [],
      }
    })
    .const()

  // Host id and internal port come from ollama-startos/startos/utils.ts.
  const ollamaUrl = (await storeJson.read((s) => s.useOllama).const(effects))
    ? await sdk.host
        .getBridgeAddress(effects, {
          packageId: 'ollama',
          hostId: 'api-multi',
          internalPort: 11434,
          ssl: false,
        })
        .const()
    : null

  const storage = await prepareContentStorage(effects, store)

  const mysqlSub = sdk.SubContainer.of(
    effects,
    { imageId: 'mysql' },
    sdk.Mounts.of().mountVolume({
      volume: sdk.volumes.db,
      subpath: null,
      mountpoint: '/var/lib/mysql',
      readonly: false,
    }),
    'mysql-sub',
  )

  const redisSub = sdk.SubContainer.of(
    effects,
    { imageId: 'redis' },
    sdk.Mounts.of(),
    'redis-sub',
  )

  const qdrantSub = sdk.SubContainer.of(
    effects,
    { imageId: 'qdrant' },
    sdk.Mounts.of().mountVolume(qdrantStorageMount),
    'qdrant-sub',
  )

  const kolibriSub = sdk.SubContainer.of(
    effects,
    { imageId: 'kolibri' },
    sdk.Mounts.of().mountVolume(kolibriHomeMount),
    'kolibri-sub',
  )

  const flatnotesSub = sdk.SubContainer.of(
    effects,
    { imageId: 'flatnotes' },
    sdk.Mounts.of().mountVolume({
      volume: sdk.volumes.main,
      subpath: 'flatnotes',
      mountpoint: '/data',
      readonly: false,
    }),
    'flatnotes-sub',
  )

  const cyberchefSub = sdk.SubContainer.of(
    effects,
    { imageId: 'cyberchef' },
    sdk.Mounts.of(),
    'cyberchef-sub',
  )
  const proxySub = sdk.SubContainer.of(
    effects,
    { imageId: 'cyberchef' },
    sdk.Mounts.of().mountVolume({
      volume: sdk.volumes.startos,
      subpath: 'nginx',
      mountpoint: '/etc/nginx/auth',
      readonly: true,
    }),
    'proxy-sub',
  )
  const containerIp = await sdk.getContainerIp(effects).const()
  const nginxConfigPath = '/etc/nginx/conf.d/default.conf'
  await cyberchefSub.writeFile(nginxConfigPath, cyberchefConfig)
  await proxySub.writeFile(
    nginxConfigPath,
    proxyConfig(containerIp, libraryUrls),
  )

  const daemons = sdk.Daemons.of(effects)
    .addDaemon('proxy', {
      subcontainer: proxySub,
      exec: {
        command: sdk.useEntrypoint(),
      },
      ready: {
        display: null,
        fn: () =>
          sdk.healthCheck.checkPortListening(effects, uiPort, {
            errorMessage: i18n('The reverse proxy is not ready'),
            successMessage: i18n('The reverse proxy is ready'),
          }),
      },
      requires: [],
    })
    .addDaemon('mysql', {
      subcontainer: mysqlSub,
      exec: {
        command: sdk.useEntrypoint([
          '--bind-address=127.0.0.1',
          '--mysqlx=OFF',
        ]),
        env: {
          MYSQL_ROOT_PASSWORD: store.mysqlRootPassword,
          MYSQL_DATABASE: 'nomad',
          MYSQL_USER: 'nomad_user',
          MYSQL_PASSWORD: store.mysqlPassword,
        },
      },
      ready: {
        display: null,
        fn: () =>
          sdk.healthCheck.runHealthScript(
            [
              'env',
              `MYSQL_PWD=${store.mysqlPassword}`,
              'mysql',
              '-h',
              '127.0.0.1',
              '-u',
              'nomad_user',
              '-e',
              'SELECT 1',
            ],
            mysqlSub,
            {
              timeout: 10_000,
              errorMessage: i18n('MySQL is not ready'),
              message: () => i18n('MySQL is ready'),
            },
          ),
      },
      requires: [],
    })
    .addDaemon('redis', {
      subcontainer: redisSub,
      exec: {
        command: [
          'redis-server',
          '--bind',
          '127.0.0.1',
          '--protected-mode',
          'yes',
          '--save',
          '',
          '--appendonly',
          'no',
        ],
      },
      ready: {
        display: null,
        fn: () =>
          sdk.healthCheck.runHealthScript(
            ['redis-cli', '-h', '127.0.0.1', 'ping'],
            redisSub,
            {
              timeout: 10_000,
              errorMessage: i18n('Redis is not ready'),
              message: () => i18n('Redis is ready'),
            },
          ),
      },
      requires: [],
    })
    .addDaemon('qdrant', {
      subcontainer: qdrantSub,
      exec: {
        command: sdk.useEntrypoint(),
        env: {
          QDRANT__TELEMETRY_DISABLED: 'true',
          QDRANT__SERVICE__HOST: '127.0.0.1',
        },
      },
      ready: {
        display: null,
        fn: () =>
          sdk.healthCheck.checkWebUrl(effects, `${appUrl(qdrant)}/readyz`, {
            timeout: 5_000,
            errorMessage: i18n('Qdrant is not ready'),
            successMessage: i18n('Qdrant is ready'),
          }),
      },
      requires: [],
    })
    .addDaemon('kolibri', {
      subcontainer: kolibriSub,
      exec: {
        command: sdk.useEntrypoint(),
        env: {
          KOLIBRI_LISTEN_ADDRESS: '127.0.0.1',
          KOLIBRI_HTTP_PORT: String(kolibri.port),
          KOLIBRI_URL_PATH_PREFIX: kolibri.path,
          KOLIBRI_ZIP_CONTENT_PORT: String(kolibriZipPort),
        },
      },
      ready: {
        display: i18n('Education Platform'),
        fn: () =>
          sdk.healthCheck.checkWebUrl(effects, appUrl(kolibri), {
            timeout: 10_000,
            errorMessage: i18n('The education platform is not ready'),
            successMessage: i18n('The education platform is ready'),
          }),
      },
      requires: [],
    })
    .addDaemon('flatnotes', {
      subcontainer: flatnotesSub,
      exec: {
        command: sdk.useEntrypoint(),
        env: {
          FLATNOTES_HOST: '127.0.0.1',
          FLATNOTES_PORT: String(flatnotes.port),
          FLATNOTES_PATH_PREFIX: flatnotes.path.slice(0, -1),
          FLATNOTES_AUTH_TYPE: 'none',
        },
      },
      ready: {
        display: i18n('Notes'),
        fn: () =>
          sdk.healthCheck.checkWebUrl(effects, appUrl(flatnotes), {
            timeout: 10_000,
            errorMessage: i18n('Notes is not ready'),
            successMessage: i18n('Notes is ready'),
          }),
      },
      requires: [],
    })
    .addDaemon('cyberchef', {
      subcontainer: cyberchefSub,
      exec: {
        command: sdk.useEntrypoint(),
      },
      ready: {
        display: i18n('Data Tools'),
        fn: () =>
          sdk.healthCheck.checkWebUrl(effects, appUrl(cyberchef), {
            timeout: 10_000,
            errorMessage: i18n('Data tools are not ready'),
            successMessage: i18n('Data tools are ready'),
          }),
      },
      requires: [],
    })

  if (storage.kind === 'blocked') {
    return daemons.addHealthCheck('content-storage', {
      ready: {
        display: i18n('Content Storage'),
        gracePeriod: 0,
        trigger: sdk.trigger.onceTrigger,
        fn: () => ({ result: 'failure', message: storage.message }),
      },
      requires: [],
    })
  }

  if (storage.kind === 'copy') {
    const fromMount = '/mnt/from'
    const toMount = '/mnt/to'
    const from = contentRoot(storage.from, fromMount)
    const to = contentRoot(storage.to, toMount)
    const source = mountStorage(sdk.Mounts.of(), storage.from, {
      subpath: null,
      mountpoint: fromMount,
      readonly: true,
    })
    const copySub = sdk.SubContainer.of(
      effects,
      { imageId: 'nomad' },
      mountStorage(source, storage.to, {
        subpath: null,
        mountpoint: toMount,
        readonly: false,
      }),
      'copy-sub',
    )
    const readPlan = async () =>
      planCopy(await copySub.subpath(from), await copySub.subpath(to))

    return daemons
      .addHealthCheck('content-storage', {
        ready: {
          display: i18n('Content Storage'),
          trigger: sdk.trigger.statusTrigger(30_000, { starting: 5_000 }),
          fn: async () => {
            try {
              const { bytes, totalBytes } = await readPlan()
              return {
                result: 'loading',
                message: i18n(
                  'Copying the library and maps: ${done} of ${total} GB',
                  { done: formatGB(bytes), total: formatGB(totalBytes) },
                ),
              }
            } catch (error) {
              if (!(error instanceof ContentStorageError)) throw error
              return { result: 'failure', message: error.message }
            }
          },
        },
        requires: [],
      })
      .addOneshot('copy-content', {
        subcontainer: copySub,
        exec: {
          fn: async (sub, abort) => {
            const { pending } = await readPlan()
            abort.throwIfAborted()
            const list = '/tmp/project-nomad-copy-files'
            await sub.writeFile(
              list,
              pending.map(({ path }) => `${path}\0`).join(''),
            )
            return {
              command: [
                'bash',
                '-c',
                copyScript,
                'copy-content',
                from,
                to,
                list,
              ],
            }
          },
        },
        requires: [],
      })
      .addOneshot('copy-done', {
        subcontainer: null,
        exec: {
          fn: async () => {
            await storeJson.update(
              effects,
              (current) =>
                current?.copyFrom === storage.from &&
                (current.contentVolume ?? thisServer) === storage.to
                  ? { ...current, copyFrom: null }
                  : null,
              { allowWriteAfterConst: true },
            )
            return null
          },
        },
        requires: ['copy-content'],
      })
  }

  const { location } = storage
  const mountContentDir = (
    mounts: ReturnType<typeof sdk.Mounts.of>,
    dir: (typeof contentDirs)[number],
    mountpoint: string,
  ) =>
    mountStorage(mounts, location, {
      subpath: join(contentRoot(location, ''), dir),
      mountpoint,
      readonly: false,
    })
  const nomadSub = sdk.SubContainer.of(
    effects,
    { imageId: 'nomad' },
    contentDirs.reduce(
      (mounts, dir) => mountContentDir(mounts, dir, `/app/storage/${dir}`),
      sdk.Mounts.of().mountVolume({
        volume: sdk.volumes.main,
        subpath: null,
        mountpoint: '/app/storage',
        readonly: false,
      }),
    ),
    'nomad-sub',
  )
  const kiwixSub = sdk.SubContainer.of(
    effects,
    { imageId: 'kiwix' },
    mountContentDir(sdk.Mounts.of(), 'zim', '/data'),
    'kiwix-sub',
  )
  const themeFile = async (name: string) =>
    readFile(await nomadSub.subpath(join(kiwixTheme.source, name)), 'utf-8')
  await kiwixSub.writeFile(
    join(kiwixTheme.dir, kiwixTheme.script),
    await themeFile(kiwixTheme.script),
  )
  await kiwixSub.writeFile(
    join(kiwixTheme.dir, kiwixTheme.list),
    (await themeFile(kiwixTheme.list)).replaceAll(
      kiwixTheme.upstreamDir,
      kiwixTheme.dir,
    ),
  )

  return daemons
    .addOneshot('kiwix-library', {
      subcontainer: nomadSub,
      exec: {
        // An empty list is valid even if newly discovered ZIM files belong in it.
        command: [
          'bash',
          '-c',
          `cd /app/storage/zim
list=${kiwixLibraryFile}
if ! grep -qs '<book' "$list"; then
  if compgen -G '*.zim' > /dev/null; then
    rm -f "$list"
  elif [ ! -f "$list" ]; then
    printf '%s\\n' '<?xml version="1.0" encoding="UTF-8"?>' '<library version="20110515"></library>' > "$list"
  fi
fi`,
        ],
      },
      requires: [],
    })
    .addDaemon('nomad', {
      subcontainer: nomadSub,
      exec: {
        command: sdk.useEntrypoint(),
        env: {
          NOMAD_RUNTIME: 'startos',
          NODE_ENV: 'production',
          HOST: '127.0.0.1',
          PORT: String(commandCenterPort),
          APP_KEY: store.appKey,
          DB_HOST: '127.0.0.1',
          DB_PORT: '3306',
          DB_DATABASE: 'nomad',
          DB_NAME: 'nomad',
          DB_USER: 'nomad_user',
          DB_PASSWORD: store.mysqlPassword,
          DB_SSL: 'false',
          REDIS_HOST: '127.0.0.1',
          REDIS_PORT: '6379',
          NOMAD_STORAGE_PATH: '/app/storage',
          NOMAD_BUNDLED_APPS: JSON.stringify(bundledApps),
          URL: url || `http://127.0.0.1:${uiPort}`,
          ...(ollamaUrl ? { NOMAD_OLLAMA_URL: `http://${ollamaUrl}` } : {}),
          LOG_LEVEL: 'info',
          DISABLE_COMPRESSION: 'false',
        },
      },
      ready: {
        display: i18n('Web Interface'),
        gracePeriod: 5 * 60 * 1000,
        fn: () =>
          sdk.healthCheck.runHealthScript(
            [
              'curl',
              '--fail',
              '--silent',
              '--show-error',
              '--max-time',
              '5',
              // Through the proxy, so this also proves the gated address is routed.
              `http://127.0.0.1:${uiPort}/api/health`,
            ],
            nomadSub,
            {
              timeout: 10_000,
              errorMessage: i18n('The web interface is not ready'),
              message: () => i18n('The web interface is ready'),
            },
          ),
      },
      requires: ['mysql', 'redis', 'proxy'],
    })
    .addDaemon('kiwix', {
      subcontainer: kiwixSub,
      exec: {
        command: sdk.useEntrypoint([
          '--library',
          `/data/${kiwixLibraryFile}`,
          '--monitorLibrary',
          '--address=127.0.0.1',
          `--urlRootLocation=${kiwix.path.slice(0, -1)}`,
        ]),
        // The image's start.sh already adds --port=$PORT, so the port comes from PORT below.
        env: {
          PORT: String(kiwix.port),
          KIWIX_SERVE_CUSTOMIZED_RESOURCES: join(
            kiwixTheme.dir,
            kiwixTheme.list,
          ),
        },
      },
      ready: {
        display: i18n('Information Library'),
        fn: () =>
          sdk.healthCheck.checkWebUrl(effects, appUrl(kiwix), {
            timeout: 10_000,
            errorMessage: i18n('The information library is not ready'),
            successMessage: i18n('The information library is ready'),
          }),
      },
      requires: ['kiwix-library'],
    })
})
