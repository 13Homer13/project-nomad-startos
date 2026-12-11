import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '1.35.2:1',
  releaseNotes: {
    en_US:
      "New action, Content Storage: keep the library and maps on a shared volume, such as an attached drive, instead of the server's own drive. It can copy the files you have. Delete Old Content then frees the space on the server.",
    es_ES:
      'Nueva acción, Almacenamiento de contenido: guarda la biblioteca y los mapas en un volumen compartido, como un disco conectado, en lugar del disco del servidor. Puede copiar los archivos que ya tienes. Después, Eliminar contenido antiguo libera el espacio en el servidor.',
    de_DE:
      'Neue Aktion „Inhaltsspeicher“: Bibliothek und Karten können auf einem gemeinsamen Volume liegen, etwa einem angeschlossenen Laufwerk, statt auf dem Laufwerk des Servers. Vorhandene Dateien können kopiert werden. „Alte Inhalte löschen“ gibt danach den Platz auf dem Server frei.',
    pl_PL:
      'Nowa akcja „Miejsce na treści”: bibliotekę i mapy można trzymać na współdzielonym woluminie, np. na podłączonym dysku, zamiast na dysku serwera. Może też skopiować posiadane pliki. Potem „Usuń stare treści” zwalnia miejsce na serwerze.',
    fr_FR:
      'Nouvelle action, « Stockage des contenus » : gardez la bibliothèque et les cartes sur un volume partagé, par exemple un disque connecté, plutôt que sur le disque du serveur. Elle peut copier vos fichiers. « Supprimer les anciens contenus » libère ensuite l’espace sur le serveur.',
  },
  migrations: {
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
