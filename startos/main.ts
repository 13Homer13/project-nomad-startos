import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import {
  contentRoot,
  ContentStorageError,
  copyProgress,
  copyScript,
  formatGB,
  requireVolume,
  thisServer,
  withVolume,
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
  kolibri,
  kolibriZipPort,
  proxyConfig,
  qdrant,
  uiHostId,
  uiPort,
  volumeFolder,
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

  // Without its volume NOMAD would download to this server, so it does not start
  // until the volume is there. Any change to the grants runs main again.
  const { contentVolume, copyFrom } = store
  let contentError: string | null = null
  if (contentVolume || copyFrom) {
    try {
      const grants = await sdk.getSharedVolumes(effects).const()
      if (copyFrom && copyFrom !== thisServer) {
        const source = requireVolume(grants, copyFrom, 'read')
        await withVolume(effects, source, async () => null)
      }
      if (contentVolume) {
        const target = requireVolume(grants, contentVolume, 'write')
        // The mounts below need their folders to exist.
        await withVolume(effects, target, async (root) => {
          for (const dir of contentDirs)
            await mkdir(join(contentRoot(contentVolume, root), dir), {
              recursive: true,
            })
        })
      }
    } catch (e) {
      if (!(e instanceof ContentStorageError)) throw e
      contentError = e.message
    }
  }
  const serving = !contentError && !copyFrom

  // Essential mounts: if one fails, the container is not built, so nothing is
  // written to this server instead.
  const mountContent = (
    mounts: ReturnType<typeof sdk.Mounts.of>,
    dir: (typeof contentDirs)[number],
    mountpoint: string,
  ) =>
    contentVolume
      ? mounts.mountSharedVolume({
          id: contentVolume,
          subpath: `${volumeFolder}/${dir}`,
          mountpoint,
          readonly: false,
        })
      : mounts.mountVolume({
          volume: sdk.volumes.content,
          subpath: dir,
          mountpoint,
          readonly: false,
        })

  const mountLocation = (
    mounts: ReturnType<typeof sdk.Mounts.of>,
    location: string,
    mountpoint: string,
    readonly: boolean,
  ) =>
    location === thisServer
      ? mounts.mountVolume({
          volume: sdk.volumes.content,
          subpath: null,
          mountpoint,
          readonly,
        })
      : mounts.mountSharedVolume({
          id: location,
          subpath: null,
          mountpoint,
          readonly,
        })
  const copyTo = contentVolume ?? thisServer
  const copyRoots = {
    from: contentRoot(copyFrom ?? thisServer, '/mnt/from'),
    to: contentRoot(copyTo, '/mnt/to'),
  }
  const copySub =
    copyFrom && !contentError
      ? sdk.SubContainer.of(
          effects,
          { imageId: 'nomad' },
          mountLocation(
            mountLocation(sdk.Mounts.of(), copyFrom, '/mnt/from', true),
            copyTo,
            '/mnt/to',
            false,
          ),
          'copy-sub',
        )
      : null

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
    sdk.Mounts.of().mountVolume({
      volume: sdk.volumes.main,
      subpath: 'qdrant',
      mountpoint: '/qdrant/storage',
      readonly: false,
    }),
    'qdrant-sub',
  )

  const nomadSub = sdk.SubContainer.of(
    effects,
    { imageId: 'nomad' },
    mountContent(
      mountContent(
        sdk.Mounts.of().mountVolume({
          volume: sdk.volumes.main,
          subpath: null,
          mountpoint: '/app/storage',
          readonly: false,
        }),
        'zim',
        '/app/storage/zim',
      ),
      'maps',
      '/app/storage/maps',
    ),
    'nomad-sub',
  )

  const kiwixSub = sdk.SubContainer.of(
    effects,
    { imageId: 'kiwix' },
    mountContent(sdk.Mounts.of(), 'zim', '/data'),
    'kiwix-sub',
  )

  const kolibriSub = sdk.SubContainer.of(
    effects,
    { imageId: 'kolibri' },
    sdk.Mounts.of().mountVolume({
      volume: sdk.volumes.main,
      subpath: 'kolibri-gen2',
      mountpoint: '/kolibri',
      readonly: false,
    }),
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

  return sdk.Daemons.of(effects)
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
    .addHealthCheck('content-storage', () => {
      if (contentError) {
        const message = contentError
        return {
          ready: {
            display: i18n('Content Storage'),
            fn: () => ({ result: 'failure', message }),
          },
          requires: [],
        }
      }
      if (!copySub) return null
      return {
        ready: {
          display: i18n('Content Storage'),
          fn: async () => {
            const { bytes, totalBytes, freeBytes, fits } = await copyProgress(
              await copySub.subpath(copyRoots.from),
              await copySub.subpath(copyRoots.to),
            )
            return fits
              ? {
                  result: 'loading',
                  message: i18n(
                    'Copying the library and maps: ${done} of ${total} GB',
                    { done: formatGB(bytes), total: formatGB(totalBytes) },
                  ),
                }
              : {
                  result: 'failure',
                  message: i18n(
                    'Not enough space to copy the library and maps: ${needed} GB still to copy, ${free} GB free. Free some space and restart Project NOMAD, or run "Content Storage" to choose another place.',
                    {
                      needed: formatGB(totalBytes - bytes),
                      free: formatGB(freeBytes),
                    },
                  ),
                }
          },
        },
        requires: [],
      }
    })
    .addOneshot('copy-content', () =>
      copySub
        ? {
            subcontainer: copySub,
            exec: {
              fn: async (sub) => {
                const { fits } = await copyProgress(
                  await sub.subpath(copyRoots.from),
                  await sub.subpath(copyRoots.to),
                )
                if (!fits) throw new Error('Not enough space for the copy')
                return {
                  command: [
                    'bash',
                    '-c',
                    copyScript,
                    'copy-content',
                    copyRoots.from,
                    copyRoots.to,
                  ],
                }
              },
            },
            requires: [],
          }
        : null,
    )
    .addOneshot('copy-done', () =>
      copySub
        ? {
            subcontainer: null,
            exec: {
              // Runs main again, which then starts NOMAD.
              fn: async () => {
                await storeJson.merge(effects, { copyFrom: null })
                return null
              },
            },
            requires: ['copy-content'],
          }
        : null,
    )
    .addOneshot('kiwix-library', () =>
      serving
        ? {
            subcontainer: nomadSub,
            exec: {
              // An empty list is valid, so NOMAD never rebuilds it. Where there
              // are ZIM files, leave none, and it rebuilds the list from them.
              command: [
                'bash',
                '-c',
                `cd /app/storage/zim
list=kiwix-library.xml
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
          }
        : null,
    )
    .addDaemon('nomad', () =>
      !serving
        ? null
        : {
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
                ...(ollamaUrl
                  ? { NOMAD_OLLAMA_URL: `http://${ollamaUrl}` }
                  : {}),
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
          },
    )
    .addDaemon('kiwix', () =>
      !serving
        ? null
        : {
            subcontainer: kiwixSub,
            exec: {
              command: sdk.useEntrypoint([
                '--library',
                '/data/kiwix-library.xml',
                '--monitorLibrary',
                '--address=127.0.0.1',
                `--urlRootLocation=${kiwix.path.slice(0, -1)}`,
              ]),
              // The image's start.sh already adds --port=$PORT, so the port comes from PORT below.
              env: {
                PORT: String(kiwix.port),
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
          },
    )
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
})
