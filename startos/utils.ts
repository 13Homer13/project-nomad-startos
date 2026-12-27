import { sdk } from './sdk'

export const uiUsername = 'nomad'
export const uiHostId = 'ui-multi'
export const kiwixInterfaceId = 'kiwix'
export const uiPort = 8080
export const commandCenterPort = 8081
export const kolibriZipPort = 8311

// The directories of the content volume, and NOMAD's folder on a shared volume
// that holds them instead.
export const contentDirs = ['zim', 'maps'] as const
export const volumeFolder = 'project-nomad'
export const kiwixLibraryFile = 'kiwix-library.xml'

export const kiwix = { port: 8090, path: '/library/' } as const
export const kolibri = { port: 8310, path: '/education/' } as const
export const flatnotes = { port: 8200, path: '/notes/' } as const
export const cyberchef = { port: 8100, path: '/tools/' } as const
export const qdrant = { port: 6333, path: '' } as const

// Kiwix dark mode: where the Command Center image carries the files, the folder
// their resource list names, and the folder in the Kiwix subcontainer that holds
// them. Upstream keeps them in the ZIM folder, which Content Storage would copy.
export const kiwixTheme = {
  source: '/app/assets/kiwix-theme',
  upstreamDir: '/data/.nomad-kiwix-theme',
  dir: '/etc/kiwix-theme',
  list: 'resources.list',
  script: 'polyfills.js',
} as const

export const kolibriHomeMount = {
  volume: sdk.volumes.main,
  subpath: 'kolibri-gen2',
  mountpoint: '/kolibri',
  readonly: false,
}

export const qdrantStorageMount = {
  volume: sdk.volumes.main,
  subpath: 'qdrant',
  mountpoint: '/qdrant/storage',
  readonly: false,
}

export const bundledApps = {
  nomad_kiwix_server: kiwix,
  nomad_kolibri_2: kolibri,
  nomad_flatnotes: flatnotes,
  nomad_cyberchef: cyberchef,
  nomad_qdrant: qdrant,
} as const

const proxyAuth = `satisfy any;
    allow 127.0.0.1;
    deny all;
    auth_basic "StartOS";
    auth_basic_user_file /etc/nginx/auth/htpasswd;`

export function appUrl({ port, path }: { port: number; path: string }) {
  return `http://127.0.0.1:${port}${path}`
}

export function proxyConfig(containerIp: string, libraryUrls: string[]) {
  const redirects = new Map(
    libraryUrls.map((href) => {
      const url = new URL(href)
      return [`${url.protocol}//${url.hostname}`, url.href] as const
    }),
  )
  const sharedRoutes = [kolibri, flatnotes, cyberchef]
    .map(
      ({ port, path }) => `
    location = ${path.slice(0, -1)} { return 301 ${path}; }
    location ${path} { proxy_pass http://127.0.0.1:${port}; }`,
    )
    .join('\n')

  // Kiwix archive scripts must not share the main apps' browser origin.
  // The map bucket must fit a full DNS name, scheme, and nginx metadata.
  return `map_hash_bucket_size 512;

map $http_upgrade $connection_upgrade {
    default upgrade;
    '' close;
}

map $http_x_forwarded_proto $nomad_scheme {
    https https;
    default http;
}

map "$nomad_scheme://$http_host" $nomad_request_origin {
    ~^(?<nomad_http_origin>http://.+):80$ $nomad_http_origin;
    ~^(?<nomad_https_origin>https://.+):443$ $nomad_https_origin;
    default "$nomad_scheme://$http_host";
}

map "$request_method:$http_upgrade" $nomad_check_origin {
    ~^(GET|HEAD|OPTIONS|TRACE):$ 0;
    default 1;
}

map "$nomad_check_origin:$http_sec_fetch_site:$http_origin" $nomad_browser_origin {
    ~^0: $nomad_request_origin;
    "1::" $nomad_request_origin;
    "1:none:" $nomad_request_origin;
    "1:same-origin:" $nomad_request_origin;
    "1:same-origin:null" $nomad_request_origin;
    ~^1:(?:same-origin|none)?: $http_origin;
    default '';
}

map "$nomad_scheme://$host" $library_url {
    default '';
${Array.from(redirects, ([origin, href]) => `    "${origin}" "${href}";`).join('\n')}
}

absolute_redirect off;
proxy_http_version 1.1;
proxy_buffering off;
proxy_request_buffering off;
proxy_read_timeout 1h;
proxy_send_timeout 1h;
proxy_set_header Host $http_host;
proxy_set_header Upgrade $http_upgrade;
proxy_set_header Connection $connection_upgrade;
proxy_set_header X-Forwarded-For $http_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;
proxy_set_header X-Forwarded-Host $http_x_forwarded_host;

server {
    listen ${uiPort};
    client_max_body_size 0;
    ${proxyAuth}
    # Basic-auth browser writes and upgrades require the main origin.
    # Early 0.4.3 images do not enforce this at the StartOS gate.
    if ($nomad_browser_origin != $nomad_request_origin) { return 403; }
    location = ${kiwix.path.slice(0, -1)} { return 301 ${kiwix.path}; }
    location = ${kiwix.path} {
        if ($library_url = '') { return 404 'Open the Information Library interface in StartOS.'; }
        return 302 $library_url;
    }
    # Search all books: the Command Center opens this path on its own origin.
    location = ${kiwix.path}search {
        if ($library_url = '') { return 404 'Open the Information Library interface in StartOS.'; }
        return 302 \${library_url}search$is_args$args;
    }
    ${sharedRoutes}
    location / { proxy_pass http://127.0.0.1:${commandCenterPort}; }
}

server {
    listen ${containerIp}:${kiwix.port};
    ${proxyAuth}
    location / { proxy_pass http://127.0.0.1:${kiwix.port}; }
}

server {
    listen ${containerIp}:${kolibriZipPort};
    location / { proxy_pass http://127.0.0.1:${kolibriZipPort}; }
}
`
}

export const cyberchefConfig = `server {
    listen 127.0.0.1:${cyberchef.port};
    absolute_redirect off;
    location ${cyberchef.path} {
        alias /usr/share/nginx/html/;
        index index.html;
    }
}
`
