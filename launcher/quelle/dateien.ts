/** Bilder, Schriften und Grundgestaltung kommen von der Website. Im fertigen Programm liegen sie als Kopie unter mit/. */
export const DATEIEN: Record<string, string> = {
  '/': 'fenster/index.html', '/fenster.js': 'fenster/fenster.js', '/fenster.css': 'fenster/fenster.css',
  '/basis.css': '../web/basis.css', '/logo.webp': '../material/logo/logo.webp', '/siegel.webp': '../material/logo/siegel.webp', '/bild/heer.webp': '../material/bilder/hintergrund-heer.webp',
  ...Object.fromEntries(['rahmen', 'rauch', 'stein-0'].map((n) => [`/bild/${n}.webp`, `../web/bild/${n}.webp`])),
  ...Object.fromEntries(['kohle-heiss', 'kohle-kalt', 'flamme', 'balken', 'wald-0', 'moor-0', 'kueste-0', 'berge-0', 'hoehle-0'].map((n) => [`/bild/${n}.webp`, `../web/bild/${n}.webp`])),
  '/schrift/text-400.woff2': '../material/schrift/alegreya-sans-latin-400-normal.woff2', '/schrift/text-700.woff2': '../material/schrift/alegreya-sans-latin-700-normal.woff2', '/schrift/titel-700.woff2': '../material/schrift/cinzel-latin-700-normal.woff2',
};
