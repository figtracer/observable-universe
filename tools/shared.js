// What the tools share: where the repository's files are, and which photographs a command was asked about.
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { photos } from '../public/assets/catalog.js';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** The file behind a picture address such as /img/wide.jpg?v=3. */
export const pictureFile = src => path.join(root, 'public', src.split('?')[0]);

/** The photographs named on the command line, or all of them. Exits with the list of names when one is unknown. */
export function chosenPhotos(args) {
  const slugs = args.filter(a => !a.startsWith('-'));
  const unknown = slugs.filter(s => !photos[s]);
  if (unknown.length) {
    console.error(`No photograph called ${unknown.join(', ')} in public/assets/catalog.js. There are: ${Object.keys(photos).join(', ')}`);
    process.exit(2);
  }
  return slugs.length ? slugs : Object.keys(photos);
}

export const fail = message => { console.error(message); process.exit(1); };
