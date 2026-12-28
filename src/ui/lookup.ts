import { count, readChesscom, readLichess, type Habits, type Played, type Player, type Site } from '../core/player';
import type { Side } from '../core/types';

/** Enough to show someone's habits, and quick to fetch. */
const GAMES = 200, MONTHS = 8, PATIENCE = 45_000;
/** The message is shown as it is. */
export class LookupError extends Error {}
const SITE = { lichess: 'Lichess', chesscom: 'Chess.com' };
const found = new Map<string, Player>();

async function get(site: Site, url: string, accept: string): Promise<Response> {
  let r: Response;
  try { r = await fetch(url, { headers: { Accept: accept }, signal: AbortSignal.timeout(PATIENCE), credentials: 'omit' }); }
  catch { throw new LookupError(`${SITE[site]} didn’t answer. Check your connection, then try again.`); }
  if (r.status === 429) throw new LookupError(`${SITE[site]} is busy. Wait a minute, then try again.`);
  return r;
}
const missing = (site: Site, name: string) => new LookupError(`${SITE[site]} has no player called ${name}. Check the spelling.`);
const refused = (site: Site) => new LookupError(`${SITE[site]} didn’t share the games. Try again later, or play a rating instead.`);

async function lichess(name: string, side: Side): Promise<Played[]> {
  const who = encodeURIComponent(name);
  const r = await get('lichess', `https://lichess.org/api/games/user/${who}?max=${GAMES}&color=${side}&perfType=bullet,blitz,rapid,classical,correspondence`, 'application/x-ndjson');
  // "Not found" can also mean the list itself was refused, so ask about the player before blaming the spelling.
  if (r.status === 404 && (await get('lichess', `https://lichess.org/api/user/${who}`, 'application/json')).status === 404) throw missing('lichess', name);
  if (!r.ok) throw refused('lichess');
  return readLichess(await r.text(), name);
}
async function chesscom(name: string, side: Side): Promise<Played[]> {
  const r = await get('chesscom', `https://api.chess.com/pub/player/${encodeURIComponent(name.toLowerCase())}/games/archives`, 'application/json');
  if (r.status === 404) throw missing('chesscom', name);
  if (!r.ok) throw refused('chesscom');
  const months: string[] = (await r.json()).archives ?? [], games: Played[] = [];
  for (const url of months.slice(-MONTHS).reverse()) {
    if (games.length >= GAMES) break;
    // Only ever follow links back to the same place.
    if (!url.startsWith('https://api.chess.com/pub/player/')) continue;
    const m = await get('chesscom', url, 'application/json');
    if (!m.ok) { if (games.length) break; throw refused('chesscom'); }
    games.push(...readChesscom(await m.json(), name).filter((g) => g.side === side));
  }
  return games.slice(0, GAMES);
}

/** Reads a player's recent public games with one colour. Kept until the app closes, never saved. */
export async function lookUp(site: Site, name: string, side: Side): Promise<Player> {
  const id = `${site}/${name.toLowerCase()}/${side}`, had = found.get(id);
  if (had) return had;
  let games: Played[];
  try { games = await (site === 'lichess' ? lichess : chesscom)(name, side); } catch (e) { throw e instanceof LookupError ? e : refused(site); }
  if (!games.length) throw new LookupError(`${name} has no recent games as ${side === 'white' ? 'White' : 'Black'} on ${SITE[site]}.`);
  const habits: Habits = new Map();
  for (const [i, g] of games.entries()) { count(habits, g); if (i % 15 === 14) await new Promise((ok) => setTimeout(ok)); }
  const player = { name, site, games: games.length, habits };
  found.set(id, player);
  return player;
}
