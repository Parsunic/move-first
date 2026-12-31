/** What the app needs to know about an opening besides its lines. Add an entry here for a new one. */
export interface Opening {
  title: string;
  side: 'white' | 'black';
  /** half-moves every line shares: drills start here once I know them */
  shared: number;
  /** half-moves of the first lesson, which shows how the opening starts */
  lesson: number;
  /** half-moves before the big branches */
  trunk: number;
  /** said before and after the first lesson */
  intro: string;
  idea: string;
  /** the position on the home screen, and its last move */
  card: { fen: string; last: string };
  /** says where the percentages on the list of lines come from, when it isn't the app's main count of games */
  sample?: string;
}
export const OPENINGS: Record<string, Opening> = {
  scotch: {
    title: 'Scotch Game', side: 'white', shared: 5, lesson: 5, trunk: 7,
    intro: 'The first three moves are always the same. I’ll show you each one, then you try.',
    idea: 'This is the Scotch Game. You open the centre early, and every line in the course goes on from here.',
    card: { fen: 'r1bqkbnr/pppp1ppp/2n5/8/3NP3/8/PPP2PPP/RNBQKB1R b KQkq - 0 4', last: 'f3d4' },
  },
  'caro-kann': {
    title: 'Caro-Kann', side: 'black', shared: 2, lesson: 4, trunk: 4,
    intro: 'You have Black, and White starts with e4. I’ll show you your first two moves, then you try.',
    idea: 'This is the Caro-Kann. Your c-pawn backs up d5, so you can take back with a pawn if White trades there.',
    card: { fen: 'rnbqkbnr/pp2pppp/2p5/3p4/3PP3/8/PPP2PPP/RNBQKBNR w KQkq d6 0 3', last: 'd7d5' },
  },
  ponziani: {
    title: 'Ponziani', side: 'white', shared: 5, lesson: 5, trunk: 5,
    intro: 'The first three moves are always the same. I’ll show you each one, then you try.',
    idea: 'This is the Ponziani. c3 gets ready for d4, and every line in the course goes on from here.',
    card: { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/2P2N2/PP1P1PPP/RNBQKB1R b KQkq - 0 3', last: 'c2c3' },
    sample: 'Percentages show how often Black chose each third move in a sample of 25,576 Lichess games with both players rated under 2000. The sample is the first 14 minutes of download of each monthly file from August to November 2026.',
  },
};
