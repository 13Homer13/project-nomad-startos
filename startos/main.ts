import { i18n } from './i18n'
import { storeJson } from './fileModels/store.json'
import { sdk } from './sdk'
import {
  commandCenterPort,
  cyberchefPort,
  flatnotesPort,
  kiwixPort,
  kolibriPort,
  kolibriZipPort,
  paths,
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
    }))
    .const(effects)
  if (!store?.appKey || !store.mysqlRootPassword || !store.mysqlPassword) {
    throw new Error(i18n('Missing generated secrets; restart the service.'))
  }

  const url = await sdk.host
    .getOwn(effects, 'ui-multi', (host) => {
      const iface = host?.bindings[uiPort]?.interfaces['ui']
      if (!iface) return ''
      const { addressInfo } = iface
      const hostnames = addressInfo.nonLocal.hostnames.length
        ? addressInfo.nonLocal.hostnames
        : addressInfo.hostnames
      return hostnames[0] ? addressInfo.toUrl(hostnames[0]) : ''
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

  const mysqlSub = sdk.SubContainer.of(
    effects,
    { imageId: 'mysql' },
    sdk.Mounts.of().mountVolume({
      volumeId: 'db',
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
      volumeId: 'main',
      subpath: 'qdrant',
      mountpoint: '/qdrant/storage',
      readonly: false,
    }),
    'qdrant-sub',
  )

  const nomadSub = sdk.SubContainer.of(
    effects,
    { imageId: 'nomad' },
    sdk.Mounts.of()
      .mountVolume({
        volumeId: 'main',
        subpath: null,
        mountpoint: '/app/storage',
        readonly: false,
      })
      .mountVolume({
        volumeId: 'content',
        subpath: 'zim',
        mountpoint: '/app/storage/zim',
        readonly: false,
      })
      .mountVolume({
        volumeId: 'content',
        subpath: 'maps',
        mountpoint: '/app/storage/maps',
        readonly: false,
      }),
    'nomad-sub',
  )

  const kiwixSub = sdk.SubContainer.of(
    effects,
    { imageId: 'kiwix' },
    sdk.Mounts.of().mountVolume({
      volumeId: 'content',
      subpath: 'zim',
      mountpoint: '/data',
      readonly: false,
    }),
    'kiwix-sub',
  )

  const kolibriSub = sdk.SubContainer.of(
    effects,
    { imageId: 'kolibri' },
    sdk.Mounts.of().mountVolume({
      volumeId: 'main',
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
      volumeId: 'main',
      subpath: 'flatnotes',
      mountpoint: '/data',
      readonly: false,
    }),
    'flatnotes-sub',
  )

  const cyberchefSub = sdk.SubContainer.of(
    effects,
    { imageId: 'cyberchef' },
    sdk.Mounts.of().mountAssets({
      subpath: 'cyberchef.conf',
      mountpoint: '/etc/nginx/conf.d/default.conf',
      type: 'file',
    }),
    'cyberchef-sub',
  )

  const containerIp = await sdk.getContainerIp(effects).const()

  const proxySub = sdk.SubContainer.of(
    effects,
    { imageId: 'cyberchef' },
    sdk.Mounts.of()
      .mountAssets({
        subpath: 'proxy.conf',
        mountpoint: '/etc/nginx/conf.d/default.conf',
        type: 'file',
      })
      .mountVolume({
        volumeId: 'startos',
        subpath: 'nginx',
        mountpoint: '/etc/nginx/auth',
        readonly: true,
      }),
    'proxy-sub',
  )
  // Kolibri needs the same port for its content origin as the browser sees, so the proxy
  // takes it on the container IP while Kolibri keeps it on loopback.
  await proxySub.writeFile(
    '/etc/nginx/conf.d/kolibri-zip.conf',
    `server {
    listen ${containerIp}:${kolibriZipPort};
    server_name _;
    absolute_redirect off;
    proxy_http_version 1.1;
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-For $http_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;
    location / { proxy_pass http://127.0.0.1:${kolibriZipPort}; }
}
`,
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
          sdk.healthCheck.checkWebUrl(effects, 'http://127.0.0.1:6333/readyz', {
            timeout: 5_000,
            errorMessage: i18n('Qdrant is not ready'),
            successMessage: i18n('Qdrant is ready'),
          }),
      },
      requires: [],
    })
    .addOneshot('kiwix-library', {
      subcontainer: nomadSub,
      exec: {
        command: [
          'bash',
          '-c',
          'mkdir -p /app/storage/zim && [ -f /app/storage/zim/kiwix-library.xml ] || printf \'%s\\n\' \'<?xml version="1.0" encoding="UTF-8"?>\' \'<library version="20110515"></library>\' > /app/storage/zim/kiwix-library.xml',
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
          '/data/kiwix-library.xml',
          '--monitorLibrary',
          '--address=127.0.0.1',
          `--urlRootLocation=${paths.library.slice(0, -1)}`,
        ]),
        // The image's start.sh already adds --port=$PORT, so the port comes from PORT below.
        env: {
          PORT: String(kiwixPort),
        },
      },
      ready: {
        display: i18n('Information Library'),
        fn: () =>
          sdk.healthCheck.checkWebUrl(
            effects,
            `http://127.0.0.1:${kiwixPort}${paths.library}`,
            {
              timeout: 10_000,
              errorMessage: i18n('The information library is not ready'),
              successMessage: i18n('The information library is ready'),
            },
          ),
      },
      requires: ['kiwix-library'],
    })
    .addDaemon('kolibri', {
      subcontainer: kolibriSub,
      exec: {
        command: sdk.useEntrypoint(),
        env: {
          KOLIBRI_LISTEN_ADDRESS: '127.0.0.1',
          KOLIBRI_HTTP_PORT: String(kolibriPort),
          KOLIBRI_URL_PATH_PREFIX: paths.education,
          KOLIBRI_ZIP_CONTENT_PORT: String(kolibriZipPort),
        },
      },
      ready: {
        display: i18n('Education Platform'),
        fn: () =>
          sdk.healthCheck.checkWebUrl(
            effects,
            `http://127.0.0.1:${kolibriPort}${paths.education}`,
            {
              timeout: 10_000,
              errorMessage: i18n('The education platform is not ready'),
              successMessage: i18n('The education platform is ready'),
            },
          ),
      },
      requires: [],
    })
    .addDaemon('flatnotes', {
      subcontainer: flatnotesSub,
      exec: {
        command: sdk.useEntrypoint(),
        env: {
          FLATNOTES_HOST: '127.0.0.1',
          FLATNOTES_PORT: String(flatnotesPort),
          FLATNOTES_PATH_PREFIX: paths.notes.slice(0, -1),
          FLATNOTES_AUTH_TYPE: 'none',
        },
      },
      ready: {
        display: i18n('Notes'),
        fn: () =>
          sdk.healthCheck.checkWebUrl(
            effects,
            `http://127.0.0.1:${flatnotesPort}${paths.notes}`,
            {
              timeout: 10_000,
              errorMessage: i18n('Notes is not ready'),
              successMessage: i18n('Notes is ready'),
            },
          ),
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
          sdk.healthCheck.checkWebUrl(
            effects,
            `http://127.0.0.1:${cyberchefPort}${paths.tools}`,
            {
              timeout: 10_000,
              errorMessage: i18n('Data tools are not ready'),
              successMessage: i18n('Data tools are ready'),
            },
          ),
      },
      requires: [],
    })
})
