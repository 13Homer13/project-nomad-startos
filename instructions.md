# Project NOMAD

## Documentation

- [Project NOMAD README](https://github.com/Crosstalk-Solutions/project-nomad/blob/main/README.md) — what the project is and every capability it bundles.
- [Project NOMAD FAQ](https://github.com/Crosstalk-Solutions/project-nomad/blob/main/FAQ.md) — common questions, including content sizes.

## What you get on StartOS

The **Command Center** links to the **Information Library**, **Education Platform**, **Notes**, and **Data Tools**. You can also open each app from the service page. Settings, notes, course progress and your AI knowledge-base files survive a backup.

## Getting set up

1. On the service page, run **Set Web UI Password** from the critical task. Pick a place to save it — the username is `nomad` and the password is shown only once.
2. Open the **Web UI** and enter those credentials. That login also covers Education Platform, Notes, and Data Tools on the same address. The Information Library opens at a separate address; enter the same password there.
3. In the Command Center, run **Easy Setup** to pick the first content collections, then let them download.
4. For the AI assistant, run the **AI Assistant** action and turn on **Use Ollama**. StartOS then lists **Ollama** as a dependency and offers to install it if you don't have it; keep it running for the assistant to work. NOMAD adds an **AI Assistant** tile and lets you pull models from its settings.
5. Download more library and map content from the Command Center whenever you want it.

## Using Project NOMAD

The Command Center dashboard is the hub: each tile opens its app, and the Settings pages manage models, content updates and the systems pages.

### Information Library

Offline Wikipedia, medical references, how-to guides and ebooks, downloaded from the Command Center and read here. **Search all books** on the dashboard searches your books in one language at once, and the moon button in the library switches to dark mode. The library runs on a separate address to keep archived pages separate from your notes and dashboard. If you use a public domain for the Command Center, enable it on the **Information Library** interface too. If the tile can't find the library on your current hostname, open the Information Library interface from StartOS.

### Education Platform

Khan Academy courses with progress tracking. The first time you open it, Kolibri's setup wizard asks you to create a facility and its admin account. Use its HTTPS address for interactive lessons. If you use a public domain, enable its HTTPS address on **Kolibri Content** too.

### Notes and Data Tools

Notes is a local Markdown notebook; Data Tools is CyberChef for encoding, encrypting and analysing data. Both sit behind the same web password as the rest.

### AI Assistant

Available once **Use Ollama** is on in the **AI Assistant** action and the Ollama package is running. Pull a model in its settings, then chat; documents you upload to the knowledge base are embedded so answers can cite them. If other services use the same Ollama, note that a model you delete in NOMAD is gone for them too.

### Keeping the library on another drive

The library and maps can live on a shared volume, such as an attached drive, instead of the server's own drive.

1. In StartOS, open **System → Shared Volumes**, add the drive, and give Project NOMAD **read/write** access to it.
2. Run **Content Storage**, choose the volume, and leave **Copy my files there** on. The Command Center and library come back when the copy is done; the service page shows how far it is.
3. Check that your library and maps are there, then run **Delete Old Content** to free the space on the server. It leaves the originals in place if a file is missing or its size differs.

If cleanup is blocked, put the missing files back on the volume or switch to **This server** without copying and repeat the move.

A network share works but may be slow. If the drive is disconnected, the Command Center and library stop and the **Content Storage** check says why; your notes and courses keep working. Don't use the same shared volume for Project NOMAD on two servers.

### Downloads and your IP address

Library and map downloads are fetched by the server itself, so the sites they come from see your server's address. If you publish Project NOMAD through a tunnel to keep your home IP private, send its outbound traffic through that tunnel too. If you use a tunnel for another reason, there is nothing to change.

## Limitations

- Backups keep settings, notes, accounts, course progress, and your knowledge-base files. They omit the offline library, maps, downloaded lessons, and the knowledge base's search index. Keep a separate copy of any lessons you can't re-import from their original source.
- After a restore, select your shared content storage again or re-download the library and maps. Re-import lessons from the Education Platform's device page.
- To rebuild the search index, turn on **Use Ollama** and make sure the Ollama service is running. Then open **Knowledge Base** in the AI Assistant and choose **Sync Storage**. Use **Retry** on any file that failed to index.
- The Supply Depot is gone: the bundled apps are fixed, with no custom containers.
- Updates, start/stop and resource graphs are handled from StartOS rather than in the app.
