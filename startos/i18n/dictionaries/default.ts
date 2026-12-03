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
} as const

/**
 * Plumbing. DO NOT EDIT.
 */
export type I18nKey = keyof typeof dict
export type LangDict = Record<(typeof dict)[I18nKey], string>
export default dict
