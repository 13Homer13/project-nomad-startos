export const uiUsername = 'nomad'

// The reverse proxy's gated port; each path is an app on loopback (keep equal to patch 0009).
export const uiPort = 8080
export const paths = {
  library: '/library/',
  education: '/education/',
  notes: '/notes/',
  tools: '/tools/',
} as const

// Loopback ports behind the proxy (keep equal to STARTOS_SERVICE_PORTS in patch 0001).
export const commandCenterPort = 8081
export const kiwixPort = 8090
export const kolibriPort = 8310
export const flatnotesPort = 8200
export const cyberchefPort = 8100

// Kolibri serves its content origin here on loopback; the proxy re-listens on the container IP.
export const kolibriZipPort = 8311
