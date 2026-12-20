import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '1.35.3:0',
  releaseNotes: {
    en_US:
      "Updates Project NOMAD to 1.35.3 (dependency updates, refreshed React DevDocs and Hundred Rabbits ZIMs). Backups are smaller: the AI knowledge base's search index and the Education Platform's downloaded lessons are now left out, because both can be rebuilt. After a restore, press Sync Storage in the Knowledge Base to rebuild the index, and re-import lessons from the Education Platform's device page. Accounts, classes and progress are still backed up.",
    es_ES:
      'Actualiza Project NOMAD a 1.35.3 (dependencias actualizadas y ZIM de React DevDocs y Hundred Rabbits renovados). Las copias de seguridad son más pequeñas: el índice de búsqueda de la base de conocimiento de IA y las lecciones descargadas de la Plataforma educativa ya no se incluyen, porque ambos se pueden reconstruir. Tras una restauración, pulsa Sync Storage en la Base de conocimiento para reconstruir el índice y vuelve a importar las lecciones desde la página del dispositivo de la Plataforma educativa. Las cuentas, las clases y el progreso siguen incluidos.',
    de_DE:
      'Aktualisiert Project NOMAD auf 1.35.3 (aktualisierte Abhängigkeiten, erneuerte ZIMs für React DevDocs und Hundred Rabbits). Backups werden kleiner: Der Suchindex der KI-Wissensdatenbank und die heruntergeladenen Lektionen der Bildungsplattform werden nicht mehr gesichert, weil sich beide neu aufbauen lassen. Nach einer Wiederherstellung in der Wissensdatenbank auf „Sync Storage“ klicken, um den Index neu aufzubauen, und die Lektionen über die Geräteseite der Bildungsplattform erneut importieren. Konten, Klassen und Fortschritt werden weiterhin gesichert.',
    pl_PL:
      'Aktualizuje Project NOMAD do 1.35.3 (zaktualizowane zależności, odświeżone pliki ZIM React DevDocs i Hundred Rabbits). Kopie zapasowe są mniejsze: indeks wyszukiwania bazy wiedzy AI i pobrane lekcje Platformy edukacyjnej nie są już kopiowane, bo oba da się odbudować. Po przywróceniu naciśnij „Sync Storage” w Bazie wiedzy, aby odbudować indeks, i ponownie zaimportuj lekcje ze strony urządzenia Platformy edukacyjnej. Konta, klasy i postępy nadal są w kopii.',
    fr_FR:
      'Met à jour Project NOMAD en 1.35.3 (dépendances mises à jour, ZIM React DevDocs et Hundred Rabbits renouvelés). Les sauvegardes sont plus petites : l’index de recherche de la base de connaissances IA et les leçons téléchargées de la Plateforme éducative n’y figurent plus, car les deux peuvent être reconstruits. Après une restauration, appuyez sur « Sync Storage » dans la Base de connaissances pour reconstruire l’index, puis réimportez les leçons depuis la page de l’appareil de la Plateforme éducative. Les comptes, les classes et la progression restent sauvegardés.',
  },
  migrations: {
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
