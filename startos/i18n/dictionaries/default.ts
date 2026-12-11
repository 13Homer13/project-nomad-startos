export const DEFAULT_LANG = 'en_US'

const dict = {
  // main.ts
  'Starting Project NOMAD!': 0,
  'Web Interface': 1,
  'The web interface is ready': 2,
  'The web interface is not ready': 3,
  'MySQL is ready': 4,
  'MySQL is not ready': 5,
  'Redis is ready': 6,
  'Redis is not ready': 7,
  'Qdrant is ready': 8,
  'Qdrant is not ready': 9,
  'Missing generated secrets; restart the service.': 10,

  'Information Library': 11,
  'The information library is ready': 12,
  'The information library is not ready': 13,
  'Education Platform': 14,
  'The education platform is ready': 15,
  'The education platform is not ready': 16,
  Notes: 17,
  'Notes is ready': 18,
  'Notes is not ready': 19,
  'Data Tools': 20,
  'Data tools are ready': 21,
  'Data tools are not ready': 22,

  // interfaces.ts
  'Web UI': 23,
  'The web interface of Project NOMAD': 24,
  'Offline Wikipedia, medical references, how-to guides and ebooks.': 25,
  'Khan Academy courses with progress tracking.': 26,
  'Kolibri Content': 27,
  'Interactive course content served by Kolibri. Opened inside the Education Platform.': 28,
  'Local note-taking with Markdown.': 29,
  'Data encoding, encryption and analysis tools.': 30,

  // set-password.ts
  'Set Web UI Password': 31,
  'Reset Web UI Password': 32,
  'Generate the password your browser asks for when you open any Project NOMAD interface. The username is always "nomad". Running this again replaces the existing password.': 33,
  'The current password stops working as soon as this runs. Browsers cache these logins, so open a private window if the old one still seems to work.': 34,
  'Web UI Password Set': 35,
  'Your browser asks for these the next time you open a Project NOMAD interface. Save the password now — it is not shown again.': 36,
  Username: 37,
  Password: 38,

  // watchPassword.ts
  'Set the web UI password before starting Project NOMAD': 39,

  // dependencies.ts
  'Optional: local AI chat and embeddings, turned on with the AI Assistant action.': 40,

  // main.ts (proxy)
  'The reverse proxy is ready': 41,
  'The reverse proxy is not ready': 42,
  // actions/aiAssistant.ts
  'Use Ollama': 43,
  'On: the AI assistant and knowledge base use the Ollama package, and StartOS lists it as a dependency to install and keep running. Off: the AI pages report the assistant as unavailable, whether or not Ollama is installed.': 44,
  'AI Assistant': 45,
  'Turn the local AI assistant on or off. It runs on the Ollama package. Saving restarts Project NOMAD if it is running.': 46,

  // contentFiles.ts, main.ts (content)
  'Content Storage': 47,
  'The shared volume ${volume}, which holds the library and maps, is not available. Reconnect it, then restart Project NOMAD if it does not recover by itself.': 48,
  'Project NOMAD no longer has access to a shared volume that holds its library and maps. Give it access under Shared Volumes in StartOS, or run "Content Storage" to choose another place.': 49,
  'Project NOMAD has read-only access to ${volume}, which holds the library and maps. Change the access to read/write in StartOS, or run "Content Storage" to choose another place.': 50,
  'Copying the library and maps: ${done} of ${total} GB': 51,
  'Not enough space to copy the library and maps: ${needed} GB still to copy, ${free} GB free. Free some space and restart Project NOMAD, or run "Content Storage" to choose another place.': 52,

  // actions/contentStorage.ts
  'Choose where Project NOMAD keeps its library and maps: on this server, or on a shared volume such as an attached drive.': 53,
  'A new location restarts Project NOMAD. Copying a large library can take hours.': 54,
  Location: 55,
  'A shared volume appears here once you give Project NOMAD access to it under Shared Volumes in StartOS. It needs read/write access.': 56,
  'This server': 57,
  'Shared volume: ${volume}': 58,
  'Shared volume: ${volume} (network, may be slow)': 59,
  'Copy my files there': 60,
  'On: the library and maps you have are copied to the new location, and the originals stay where they are. The Command Center and library cannot be used until the copy is done. Off: Project NOMAD shows only what is already at the new location.': 61,
  'Project NOMAD needs read/write access to that shared volume. Change its access under Shared Volumes in StartOS, then run this action again.': 62,

  // actions/deleteOldContent.ts
  'Delete Old Content': 63,
  'Free space on this server by deleting the library and maps left there after a move to a shared volume. The files on the shared volume stay.': 64,
  'The files are deleted permanently.': 65,
  'Available once the library and maps are on a shared volume and any copy has finished.': 66,
  'Files to delete': 67,
  'Library and maps on this server · ${size} GB': 68,
  'There is no library or map content on this server.': 69,
  'The shared volume lacks matching copies of ${count} files. Copy them before deleting the originals.': 70,
  'Old Content Deleted': 71,
  'Freed ${size} GB on this server.': 72,
  'Project NOMAD could not prepare its library and map folders on ${volume}. Check the available space and write access, then restart Project NOMAD.': 73,
  'The destination already has a different entry at ${path}. Move it out of the way or choose another location, then try the copy again.': 74,
} as const

/**
 * Plumbing. DO NOT EDIT.
 */
export type I18nKey = keyof typeof dict
export type LangDict = Record<(typeof dict)[I18nKey], string>
export default dict
