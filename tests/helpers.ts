import { readFileSync } from 'node:fs';
import type { Book } from '../src/core/book';
import { OPENINGS } from '../src/core/openings';
import type { Line } from '../src/core/types';

export const allLines = JSON.parse(readFileSync('data/repertoire.json', 'utf8')).lines as Line[];
/** Every opening in the app. A new one is tested as soon as it has an entry in src/core/openings.ts. */
export const books = Object.keys(OPENINGS).map((id) => JSON.parse(readFileSync(`src/data/${id}.json`, 'utf8')) as Book);
export const book = books[0], caro = books.find((b) => b.opening === 'caro-kann')!, ponziani = books.find((b) => b.opening === 'ponziani')!;
export const find = (test: (l: Line) => boolean, from = book) => { const l = from.lines.find(test); if (!l) throw new Error('No such line'); return l; };
export const bookOf = (l: Line) => books.find((b) => b.opening === l.opening)!;
