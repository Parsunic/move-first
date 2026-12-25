/** How well I still remember one position. Built from the saved answers with FSRS, so nothing extra is stored. */
import { createEmptyCard, fsrs, Rating, type Card, type Grade } from 'ts-fsrs';
import type { Attempt } from './trainer';

export const DAY = 86400000;
/** A position is due when the chance of remembering it drops to 90%. */
const model = fsrs({ request_retention: 0.9, enable_short_term: false, enable_fuzz: false, maximum_interval: 365 });

export interface Memory { card: Card; due: number }
interface Answer { grade: Grade; at: number; fresh: boolean }

/** One grade per visit: right is good, right with help or after another sound move is hard, a miss or "Show move" is again. */
export function answers(attempts: Attempt[]): Answer[] {
  const out: Answer[] = [], shown = new Set<string>();
  for (const a of attempts) {
    if (a.mode === 'learn') { shown.add(a.session); continue; }
    const wrong = a.result === 'miss' || a.result === 'shown', easy = (a.result === 'correct' || a.result === 'accepted') && !a.hint;
    const grade: Grade = wrong ? Rating.Again : easy ? Rating.Good : Rating.Hard;
    if (a.attempt === 1 || !out.length) out.push({ grade, at: a.at, fresh: shown.has(a.session) });
    else if (wrong) out.at(-1)!.grade = Rating.Again;
  }
  return out;
}
export function remember(attempts: Attempt[]): Memory | null {
  let card: Card | undefined, due = 0;
  for (const a of answers(attempts)) {
    card = model.next(card ?? createEmptyCard(new Date(a.at)), new Date(a.at), a.grade).card;
    // Right after being shown the move, a right answer proves little. Ask again the next day.
    due = a.fresh ? Math.min(card.due.getTime(), a.at + DAY) : card.due.getTime();
  }
  return card ? { card, due } : null;
}
export const recall = (m: Memory, now: number) => model.get_retrievability(m.card, new Date(Math.max(now, m.card.last_review!.getTime())), false);
/**
 * Mastery from 0 to 1. It grows with how long the memory lasts (half way at 10 days)
 * and fades as the chance of remembering drops.
 */
export const mastery = (m: Memory | null, now: number) => (m ? (m.card.stability / (m.card.stability + 10)) * recall(m, now) ** 3 : 0);
