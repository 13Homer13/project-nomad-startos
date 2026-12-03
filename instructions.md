# Project NOMAD

## Documentation

- [Project NOMAD README](https://github.com/Crosstalk-Solutions/project-nomad/blob/main/README.md) — what the project is and every capability it bundles.
- [Project NOMAD FAQ](https://github.com/Crosstalk-Solutions/project-nomad/blob/main/FAQ.md) — common questions, including content sizes.

## What you get on StartOS

One web address with five apps on it: the **Command Center** (the dashboard that ties everything together), the **Information Library**, the **Education Platform**, **Notes**, and **Data Tools**. Each also appears as its own interface on the service page, at its path on that address. Settings, notes, course progress and the AI knowledge base survive a backup.

## Getting set up

1. On the service page, run **Set Web UI Password** from the critical task. Pick a place to save it — the username is `nomad` and the password is shown only once.
2. Open the **Web UI** address and enter those credentials. The browser asks once; every app tile and interface on the same address uses the same login.
3. In the Command Center, run **Easy Setup** to pick the first content collections, then let them download.
4. For the AI assistant, run the **AI Assistant** action and turn on **Use Ollama**. StartOS then lists **Ollama** as a dependency and offers to install it if you don't have it; keep it running for the assistant to work. NOMAD adds an **AI Assistant** tile and lets you pull models from its settings.
5. Download more library and map content from the Command Center whenever you want it.

## Using Project NOMAD

The Command Center dashboard is the hub: each tile opens its app, and the Settings pages manage models, content updates and the systems pages.

### Information Library

Offline Wikipedia, medical references, how-to guides and ebooks, downloaded from the Command Center and read here.

### Education Platform

Khan Academy courses with progress tracking. The first time you open it, Kolibri's setup wizard asks you to create a facility and its admin account. Use its HTTPS address: interactive apps don't load from a plain-HTTP address.

### Notes and Data Tools

Notes is a local Markdown notebook; Data Tools is CyberChef for encoding, encrypting and analysing data. Both sit behind the same web password as the rest.

### AI Assistant

Available once **Use Ollama** is on in the **AI Assistant** action and the Ollama package is running. Pull a model in its settings, then chat; documents you upload to the knowledge base are embedded so answers can cite them.

### Downloads and your IP address

Library and map downloads are fetched by the server itself, so the sites they come from see your server's address. If you publish Project NOMAD through a tunnel to keep your home IP private, send its outbound traffic through that tunnel too. If you use a tunnel for another reason, there is nothing to change.

## Limitations

- Downloaded content is large and is **not** included in backups. Settings, notes, progress and the knowledge base are — re-download the library after a restore.
- The Supply Depot is gone: the bundled apps are fixed, with no custom containers.
- Updates, start/stop and resource graphs are handled from StartOS rather than in the app.
