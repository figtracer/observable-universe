# Observable Universe

Nuno Gonçalves's astrophotography log. The home page lists the photographs. Each photograph has its own page with a zoomable picture, marked objects, capture details and a single-frame comparison.

Live at https://universe.nunocgoncalves.com, deployed on Vercel.

## Layout

```
public/                    everything that is served, and nothing else
  index.html               the hub: one entry per photograph, newest first
  <slug>/index.html        a photograph's page; <body data-photo="<slug>"> names its catalogue entry
  assets/catalog.js        the objects, where they sit in each photograph, each photograph's sky model
  assets/explorer.js       the zoomable picture, the objects table, the comparison slider
  assets/site.css          all styles
  img/                     the pictures
tests/site.spec.js         end-to-end tests, driven by the catalogue
vercel.json                hosting: serves public/, no build, no install
```

The site is static. There is no build step and no runtime dependency; Node is used only to run the tests.

## Develop

```sh
npm install     # once: installs the test runner
npm run dev     # serves public/ at http://localhost:4173
npm test        # runs the tests on desktop and phone profiles
```

`npm test` starts its own server. It needs a browser: run `npx playwright install chromium` once, or set `CHROME_PATH` to a Chrome you already have.

CI runs the same tests on every push to `main` and on pull requests.

## Adding a photograph

1. Put the pictures in `public/img/`: full size, a 1600 px preview, the stacked comparison and the single frame.
2. Add an entry to `photos` in `public/assets/catalog.js`, with any new objects in `O`.
3. Copy an existing photograph folder in `public/`, rename it to the new slug and edit its text.
4. Add the entry to the top of the list in `public/index.html`.
5. Run `npm test`. The tests read the catalogue, so the new page is covered without changing them.

## Working rules

- Only `public/` is served. Tools, tests and notes live outside it.
- Keep it static: ask before adding a build step or a dependency the site needs at run time.
- `catalog.js` is the one place that says what is in a photograph and where. Pages and tests read it; do not repeat positions elsewhere.
- Pictures are cached for a year. When a file in `public/img/` changes, change its `?v=` number wherever it is referenced.
- RAW files and full-size masters do not go in git.
- The site states only what the capture data supports. Do not invent places, dates or biography.
- Check a change to a page in a browser at desktop and phone widths, and run `npm test`, before pushing.
