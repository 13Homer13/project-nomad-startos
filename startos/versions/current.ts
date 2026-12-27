import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

export const current = VersionInfo.of({
  version: '1.36.1:0',
  releaseNotes: {
    en_US:
      'Updates Project NOMAD to 1.36.1: search all your library books at once from the Command Center, dark mode in the Information Library, map pin layers you can export and import, copy buttons in the AI chat, and a cancel button for benchmarks. Also includes upstream security and download fixes.',
    es_ES:
      'Actualiza Project NOMAD a 1.36.1: busca en todos los libros de tu biblioteca a la vez desde el Command Center, modo oscuro en la Biblioteca de información, capas de marcadores en los mapas que puedes exportar e importar, botones para copiar en el chat de IA y un botón para cancelar las pruebas de rendimiento. Incluye también correcciones de seguridad y de descargas del proyecto original.',
    de_DE:
      'Aktualisiert Project NOMAD auf 1.36.1: alle Bücher der Bibliothek auf einmal im Command Center durchsuchen, Dunkelmodus in der Informationsbibliothek, Ebenen für Kartenmarkierungen mit Export und Import, Kopierschaltflächen im KI-Chat und eine Schaltfläche zum Abbrechen von Benchmarks. Enthält außerdem Sicherheits- und Download-Korrekturen des Originalprojekts.',
    pl_PL:
      'Aktualizuje Project NOMAD do 1.36.1: wyszukiwanie we wszystkich książkach biblioteki naraz z Command Center, tryb ciemny w Bibliotece informacji, warstwy pinezek na mapach z eksportem i importem, przyciski kopiowania w czacie AI oraz przycisk anulowania testu wydajności. Zawiera też poprawki bezpieczeństwa i pobierania z projektu źródłowego.',
    fr_FR:
      'Met à jour Project NOMAD en 1.36.1 : recherche dans tous les livres de la bibliothèque à la fois depuis le Command Center, mode sombre dans la Bibliothèque d’information, calques de repères sur les cartes avec export et import, boutons de copie dans le chat IA et bouton d’annulation des tests de performance. Comprend aussi des correctifs de sécurité et de téléchargement du projet d’origine.',
  },
  migrations: {
    up: async ({ effects }) => {},
    down: IMPOSSIBLE,
  },
})
