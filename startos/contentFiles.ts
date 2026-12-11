import { T } from '@start9labs/start-sdk'
import { lstat, readdir, readFile, rm, statfs } from 'node:fs/promises'
import { join } from 'node:path'
import { i18n } from './i18n'
import { sdk } from './sdk'
import { contentDirs, volumeFolder } from './utils'

/** Where the content can be: this server, or a shared volume's ID. */
export const thisServer = 'server'

/** A shared volume cannot be used; the message says why. */
export class ContentStorageError extends Error {}

const offline = (volume: string) =>
  new ContentStorageError(
    i18n(
      'The shared volume ${volume}, which holds the library and maps, is not available. Reconnect it, then restart Project NOMAD if it does not recover by itself.',
      { volume },
    ),
  )

/** The grant for a chosen volume, or a ContentStorageError. */
export function requireVolume(
  grants: readonly T.GrantedSharedVolume[],
  id: string,
  access: 'read' | 'write',
) {
  const grant = grants.find((g) => g.id === id)
  if (!grant) {
    throw new ContentStorageError(
      i18n(
        'Project NOMAD no longer has access to a shared volume that holds its library and maps. Give it access under Shared Volumes in StartOS, or run "Content Storage" to choose another place.',
      ),
    )
  }
  if (grant.readonly && access === 'write') {
    throw new ContentStorageError(
      i18n(
        'Project NOMAD has read-only access to ${volume}, which holds the library and maps. Change the access to read/write in StartOS, or run "Content Storage" to choose another place.',
        { volume: grant.name },
      ),
    )
  }
  if (grant.availability === 'unavailable') throw offline(grant.name)
  return grant
}

/** Run fn on the root of a shared volume, mounted for it alone. */
export async function withVolume<R>(
  effects: T.Effects,
  grant: T.GrantedSharedVolume,
  fn: (root: string) => Promise<R>,
): Promise<R> {
  return sdk.SubContainer.withTemp(
    effects,
    { imageId: 'cyberchef' },
    null,
    'content-storage',
    async (sub) => {
      const mountpoint = '/mnt/content'
      const outcome = await sub.tryMountSharedVolume({
        id: grant.id,
        mountpoint,
        subpath: null,
        readonly: grant.readonly,
      })
      if (outcome.kind === 'unavailable') throw offline(grant.name)
      return fn(sub.subpath(mountpoint))
    },
  )
}

/** The content root inside a mounted location. */
export const contentRoot = (location: string, mountpoint: string) =>
  location === thisServer ? mountpoint : join(mountpoint, volumeFolder)

// Unfinished downloads and copies, and the list Kiwix reads, which NOMAD
// rebuilds from the ZIM files.
const isContent = (name: string) =>
  !/\.(tmp|copying)$/.test(name) && !name.startsWith('kiwix-library.xml')

const ifPresent = async <R>(read: Promise<R>): Promise<R | null> =>
  read.catch((e) => {
    if (e?.code === 'ENOENT') return null
    throw e
  })

/** Every regular file under a content root's zim and maps, with its size. */
export async function listFiles(root: string) {
  const files = new Map<string, { size: number; allocated: number }>()
  const walk = async (path: string): Promise<void> => {
    const entries = await ifPresent(
      readdir(join(root, path), { withFileTypes: true }),
    )
    for (const entry of entries ?? []) {
      const child = join(path, entry.name)
      if (entry.isDirectory()) await walk(child)
      else if (entry.isFile()) {
        const info = await ifPresent(lstat(join(root, child)))
        if (info)
          files.set(child, { size: info.size, allocated: info.blocks * 512 })
      }
    }
  }
  for (const dir of contentDirs) await walk(dir)
  return files
}

/** The files a move to another location takes along. */
export const listContent = async (root: string) =>
  new Map(
    [...(await listFiles(root))].filter(([path]) =>
      isContent(path.slice(path.lastIndexOf('/') + 1)),
    ),
  )

/** How far a copy is, and whether the rest fits. */
export async function copyProgress(from: string, to: string) {
  const [source, target] = await Promise.all([listContent(from), listFiles(to)])
  let totalBytes = 0
  let bytes = 0
  for (const [path, { size }] of source) {
    totalBytes += size
    if (target.has(path)) bytes += size
    else bytes += Math.min(size, target.get(`${path}.copying`)?.size ?? 0)
  }
  const { bavail, bsize } = await statfs(to)
  return {
    bytes,
    totalBytes,
    freeBytes: bavail * bsize,
    fits: totalBytes - bytes <= bavail * bsize,
  }
}

/**
 * Copies from $1 to $2. A file gets its name only once it is whole, so a copy
 * cut short carries on at the next start. Existing files are never replaced.
 */
export const copyScript = `set -euo pipefail
mkdir -p "$2/zim" "$2/maps"
cd "$1"
for dir in ${contentDirs.join(' ')}; do
  [ -d "$dir" ] || continue
  find "$dir" -type f ! -name '*.tmp' ! -name '*.copying' ! -name 'kiwix-library.xml*' -print0 |
    while IFS= read -r -d '' file; do
      [ -e "$2/$file" ] && continue
      mkdir -p "$2/$(dirname "$file")"
      case "$file" in *.zim | *.pmtiles) echo "Copying $file" ;; esac
      cp -- "$file" "$2/$file.copying"
      sync -- "$2/$file.copying"
      mv -- "$2/$file.copying" "$2/$file"
    done
done
rm -f -- "$2/zim/kiwix-library.xml"`

/** The content root when the content is on this server. */
export const serverContent = sdk.volumes.content.subpath('')

/** Deletes the content on this server, for when it is kept on a volume. */
export async function deleteServerContent() {
  const dirs = contentDirs.map((dir) => sdk.volumes.content.subpath(dir))
  // Never follow a mount into the shared volume.
  const mounts = (await readFile('/proc/self/mountinfo', 'utf8'))
    .split('\n')
    .map((line) => line.split(' ')[4])
  for (const dir of dirs) {
    if (mounts.some((m) => m === dir || m?.startsWith(`${dir}/`)))
      throw new Error(`${dir} is a mount point`)
  }
  for (const dir of dirs) {
    for (const child of (await ifPresent(readdir(dir))) ?? [])
      await rm(join(dir, child), { recursive: true, force: true })
  }
}

export const formatGB = (bytes: number) => (bytes / 1e9).toFixed(1)
