import { readFileSync } from 'node:fs';
import type { Book } from '../src/core/book';
import type { Line } from '../src/core/types';

export const allLines = JSON.parse(readFileSync('data/repertoire.json', 'utf8')).lines as Line[];
export const book = JSON.parse(readFileSync('src/data/scotch.json', 'utf8')) as Book;
export const find = (test: (l: Line) => boolean) => { const l = book.lines.find(test); if (!l) throw new Error('No such line'); return l; };
