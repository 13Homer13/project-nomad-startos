import { T } from '@start9labs/start-sdk'
import { lstat, mkdir, readdir, readFile, rm, statfs } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { i18n } from './i18n'
import { sdk } from './sdk'
import { contentDirs, kiwixLibraryFile, volumeFolder } from './utils'

/** Where the content can be: this server, or a shared volume's ID. */
export const thisServer = 'server'

/** A content storage failure to display to the user. */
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

export function mountStorage(
  mounts: ReturnType<typeof sdk.Mounts.of>,
  location: string,
  options: { subpath: string | null; mountpoint: string; readonly: boolean },
) {
  return location === thisServer
    ? mounts.mountVolume({ volume: sdk.volumes.content, ...options })
    : mounts.mountSharedVolume({ id: location, ...options })
}

type ContentStorageState =
  | { kind: 'blocked'; message: string }
  | { kind: 'copy'; from: string; to: string }
  | { kind: 'serve'; location: string }

/** The Command Center and Kiwix must stay down outside `serve`. */
export async function prepareContentStorage(
  effects: T.Effects,
  {
    contentVolume,
    copyFrom,
  }: {
    contentVolume: string | null
    copyFrom: string | null
  },
): Promise<ContentStorageState> {
  const location = contentVolume ?? thisServer
  if (!contentVolume && !copyFrom) return { kind: 'serve', location }

  try {
    const grants = await sdk.getSharedVolumes(effects).const()
    if (copyFrom && copyFrom !== thisServer) {
      const source = requireVolume(grants, copyFrom, 'read')
      await withVolume(effects, source, async () => null)
    }
    if (contentVolume) {
      const grant = requireVolume(grants, contentVolume, 'write')
      await withVolume(effects, grant, async (root) => {
        try {
          for (const dir of contentDirs)
            await mkdir(join(contentRoot(location, root), dir), {
              recursive: true,
            })
        } catch (cause) {
          if (!(cause instanceof Error) || !('code' in cause)) throw cause
          console.error(cause)
          throw new ContentStorageError(
            i18n(
              'Project NOMAD could not prepare its library and map folders on ${volume}. Check the available space and write access, then restart Project NOMAD.',
              { volume: grant.name },
            ),
          )
        }
      })
    }
  } catch (error) {
    if (!(error instanceof ContentStorageError)) throw error
    return { kind: 'blocked', message: error.message }
  }

  return copyFrom
    ? { kind: 'copy', from: copyFrom, to: location }
    : { kind: 'serve', location }
}

const copySuffix = '.copying'

const isContent = (path: string) => {
  const name = basename(path)
  return (
    !name.endsWith('.tmp') &&
    !name.endsWith(copySuffix) &&
    !name.startsWith(kiwixLibraryFile)
  )
}

const ifPresent = async <R>(read: Promise<R>): Promise<R | null> =>
  read.catch((e) => {
    if (e?.code === 'ENOENT') return null
    throw e
  })

type FileSize = { size: number; allocated: number }

async function scanContent(root: string) {
  const entries = new Map<string, FileSize | null>()
  const walk = async (path: string): Promise<void> => {
    const info = await ifPresent(lstat(join(root, path)))
    if (!info) return
    entries.set(
      path,
      info.isFile() ? { size: info.size, allocated: info.blocks * 512 } : null,
    )
    if (info.isDirectory()) {
      for (const name of (await ifPresent(readdir(join(root, path)))) ?? []) {
        await walk(join(path, name))
      }
    }
  }
  for (const dir of contentDirs) await walk(dir)
  return entries
}

/** Matches completed regular files by relative path and size, not checksum. */
export async function compareContent(from: string, to: string) {
  const [source, target] = await Promise.all([
    scanContent(from),
    scanContent(to),
  ])
  let allocatedBytes = 0
  let totalBytes = 0
  const pending: {
    path: string
    size: number
    occupied: boolean
    partial: FileSize | null
  }[] = []
  for (const [path, file] of source) {
    if (!file) continue
    allocatedBytes += file.allocated
    if (!isContent(path)) continue
    totalBytes += file.size
    if (target.get(path)?.size === file.size) continue
    pending.push({
      path,
      size: file.size,
      occupied: target.has(path),
      partial: target.get(`${path}${copySuffix}`) ?? null,
    })
  }
  return { allocatedBytes, totalBytes, pending }
}

export async function planCopy(from: string, to: string) {
  const { pending, totalBytes } = await compareContent(from, to)
  let bytes = totalBytes
  let netBytes = 0
  let neededBytes = 0
  for (const { path, size, occupied, partial } of pending) {
    if (occupied) {
      throw new ContentStorageError(
        i18n(
          'The destination already has a different entry at ${path}. Move it out of the way or choose another location, then try the copy again.',
          { path },
        ),
      )
    }
    bytes -= size - Math.min(size, partial?.size ?? 0)
    netBytes += size - (partial?.allocated ?? 0)
    neededBytes = Math.max(neededBytes, netBytes)
  }
  const { bavail, bsize } = await statfs(to)
  const freeBytes = bavail * bsize
  if (neededBytes > freeBytes) {
    throw new ContentStorageError(
      i18n(
        'Not enough space to copy the library and maps: ${needed} GB still to copy, ${free} GB free. Free some space and restart Project NOMAD, or run "Content Storage" to choose another place.',
        { needed: formatGB(neededBytes), free: formatGB(freeBytes) },
      ),
    )
  }
  return { pending, bytes, totalBytes }
}

/** Copies the listed files from $1 to $2, publishing only whole files. */
export const copyScript = `set -eu
cd "$1"
while IFS= read -r -d '' file; do
  target="$2/$file"
  partial="$target${copySuffix}"
  mkdir -p -- "$(dirname "$target")"
  case "$file" in *.zim | *.pmtiles) echo "Copying $file" ;; esac
  cp --remove-destination -- "$file" "$partial"
  sync -- "$partial"
  mv -nT -- "$partial" "$target"
  if [ -e "$partial" ]; then
    printf 'The destination already has an entry at %s\\n' "$file" >&2
    exit 1
  fi
done < "$3"
rm -f -- "$2/zim/${kiwixLibraryFile}"`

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
