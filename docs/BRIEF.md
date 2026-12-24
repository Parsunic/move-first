# Build a chess opening trainer

Build a mobile-first web app that teaches me to play an opening well, including how to punish the bad moves real opponents make. I play the Scotch Game as White and the Caro-Kann as Black. Scotch comes first and gets the most depth.

**The bar:** after a few weeks with this, when an opponent leaves theory on move 4 with something bad, I should notice, know why it's bad, and find the move that punishes it.

Read everything in this folder before planning:

- `data/repertoire.json`: 84 lines (72 Scotch, 12 Caro-Kann). Every move is legal and every line was checked with Stockfish 19 at depth 18. This is the source of truth for theory. Don't add or change chess lines from memory.
- `data/explanations-sample.json`: explanations for all 236 wrong moves in one Scotch line. Match this tone and level of detail.
- `design/*.png`: the approved screens. Match them.
- `design/reference-html/`: source of the mock-up. Use it for exact sizes, colours and copy. It runs on a different runtime, so port it and don't import it.
- `pieces/*.svg`: the piece set. Adapted from RhosGFX, which is CC0, so no licence restrictions.

Start by giving me a short plan and any questions that would change the build. Then build phase 1. Stop once along the way, for the explanation check described under "Build script". Otherwise go all the way through before asking for review.

## Stack

- React, Vite, TypeScript, deployed on Vercel. Installable PWA that works offline.
- `chess.js` for rules. Write the board component yourself, as in the reference. Don't use chessground (GPL).
- No chess engine in the app until phase 4. Every answer before then is computed in advance. When free play needs one, use `stockfish` from npm, the **lite single-threaded** build, in a Web Worker. It's under 2 MB and doesn't need cross-origin isolation headers, so it works in mobile Safari. It's GPL-3, so include its licence and a link to its source.
- Progress is stored locally in IndexedDB. No account needed to train. Supabase sign-in and sync come in phase 3.

## Data model

Each line in `repertoire.json` has:

- `level`: `beginner`, `intermediate`, `advanced`, or `core` for Caro-Kann
- `kind`: `main` (Black plays well) or `punish` (Black makes a mistake)
- `trigger`: the opponent move that defines the line
- `moves`: SAN from move 1
- `startPly`: how many half-moves are already on the board when the drill starts
- `lesson`: the idea to teach
- `finalEvalCp`: evaluation in centipawns from White's point of view (10000 means checkmate)
- For `punish` only: `mistakePly` (0-based index into `moves`), `mistakeCostCp` and `mark` (`?!`, `?`, `??`)

Merge all lines into one position graph keyed by the first four FEN fields, so transpositions share progress. **The thing I learn is a position where it's my move, not a whole line.** Schedule reviews per position.

Two lines can want different moves in the same position. For example, after 4...Nf6 the beginner lines play 5.Nc3 and the advanced Mieses lines play 5.Nxc6. Tag preferred moves by level, use the move for the line being trained, and treat the other as correct theory from another line, never as a mistake.

### Build script

Write `scripts/build-repertoire.ts`, run offline with its output committed. For every position where it's my move, evaluate **every legal move** and store:

- centipawn loss against the best move, from my point of view
- the opponent's best reply and a short refutation line
- a category, headline, explanation and board arrows

Score all the moves in a position together in one multi-PV search, at depth 18 or more. Scores from separate searches can differ by 20 to 40 centipawns through noise alone. If a move lands within 15 centipawns of any threshold in this document, or a repertoire move seems to break a rule, search that position again at depth 22 before deciding.

**Explanation check.** Once the script works, show me 30 explanations picked at random from positions outside the sample, each with its FEN, my wrong move and the refutation. Keep building the board while you wait. Bad explanations would undermine everything else, so I want to catch them early.

Cache by FEN so reruns are quick. The build must fail on an illegal move, a repertoire move that loses more than 100 centipawns against the best move, or a `punish` line that doesn't leave me at least 25 centipawns better.

## Levels

| Level | Main | Punish | What it teaches |
|---|---|---|---|
| Beginner | 6 | 17 | Setups and simple rules: guard d4, castle, take free pieces, push d5 when Black doesn't take on d4 |
| Intermediate | 11 | 15 | Full classical and Four Knights lines, Steinitz 4...Qh4, two-move tactics, better pawn structures |
| Advanced | 9 | 14 | Mieses Variation, 5.Nxc6 Qf6, long forcing lines, small advantages |

All levels are open from the start. Suggest the next level once 80% of the current one is learned, but never lock anything.

## Training modes

**1. Learn.** Walk through a new line move by move. I play each move with the target shown, and see one reason for it. End on the `lesson`.

**2. Drill.** I play my side from memory. The app plays Black.

**3. Punish.** This matters as much as Drill. It has two stages:

- *Announced:* "Nf6 is a mistake. Punish it." Use this until I've solved the position twice in a row.
- *Hidden:* the same mistakes appear inside normal drills. After I respond, tell me whether I found the punishment. Real opponents don't announce their blunders, so this is the skill that counts.

Nothing may give a hidden mistake away before I move. Ignore the line's `startPly` and start where normal drills start, with a neutral title such as "Scotch Game". Black's delay, animation, sound and wording must be the same as for a good move, and there's no mark in the move line. Once I've learned the early moves, both kinds of drill can start a few moves in, but choose the starting point the same way for both.

After I solve one, explain two things: why Black's move was bad, and what my reply exploited.

**4. Review.** A mixed session of due positions across everything I've learned. From phase 2 this is the main button on the home screen.

In Drill and Review, Black plays sound moves about 60% of the time and mistakes about 40%, weighted toward positions I get wrong. Never give me the same order twice in a row.

### Judging my move

Check these in order and stop at the first match:

1. **Repertoire move:** correct. This always wins, whatever the numbers say.
2. **A repertoire move from another line or level, or a named opening** (2.Bc4, 2.f4, 3.Bc4, 3.Bb5, 4.Bc4, 4.c3 and so on): not a miss, whatever the centipawn loss. Name it, say how it differs, and let me retry.
3. **In a punish position:** accept a move that keeps at least 70% of the advantage, or is within 30 centipawns of the best, or wins the same material. Show the repertoire move as well, then put it on the board and continue from there.
4. **Within 30 centipawns of the best:** not a miss. Let me retry.
5. **Everything else:** a miss. Show why, then make me play the right move before continuing.

A retry after 2 or 4 is graded "hard", because the move was sound but I didn't remember the line.

**Scoring and wording are separate.** The rules above decide what counts as a miss. The text describes the move honestly, as the sample does. So 3.h3 isn't a miss, but the text still says "playable, but slow". Only call a move "good" if it has a real point.

### Explaining mistakes

Every wrong move needs a specific reason, never just "not the best move". Say what the opponent plays, what I lose and which squares or pieces matter. Keep it to 40 words or fewer. Draw arrows for the attackers. "Show me why" plays the refutation on the board, one move at a time.

Generate the text at build time from facts you compute (attackers and defenders of a square, material after the refutation, what was hanging, castling rights lost), then check each claim against the position. Specific errors to test for:

- saying a piece is lost when I can recapture
- saying a square is defended by a piece that is pinned or has just moved
- saying a piece is lost when the exchange only costs a pawn
- calling a sound alternative a mistake

Write explanations by hand for named openings and common mistakes. Don't call an LLM at runtime.

### Scheduling

Use FSRS (`ts-fsrs`). Correct first time is "good", correct after a hint is "hard", a miss or "Show move" is "again". Scheduling arrives in phase 2, but from phase 1 save every attempt: position, line, move played, result, hint used, whether the mistake was announced or hidden, response time and timestamp. Phase 2 uses that history to set the first schedule.

A line is "learned" when each of my positions in it has been correct in two sessions on different days.

## Interface

Dark, minimal, and the board is the only strong colour on screen. No gamification: no streaks, confetti, XP or badges.

| Token | Value |
|---|---|
| Background | `#2B2926` |
| Raised surface | `#403D39` |
| Text / muted text | `#F5F4F0` / `#BAB7AF` |
| Board light / dark | `#ECECD4` / `#76975A` |
| Last move, on light / dark | `#F5F38B` / `#BDCB4E` |
| Mistake text / square / arrow | `#F3A088` / `#E88B73` / `#C2492D` |
| Font | Schibsted Grotesk, 400 to 700 |

**Board**

- Flat green and cream squares. Coordinates sit inside the edge squares, in the opposite square's colour. Corners are square on phones and have a 4px radius on desktop.
- Both squares of the last move are highlighted. Legal targets show as dots, and captures as rings.
- Support tap-tap and drag. A dragged piece lifts above my finger. Moves animate in about 200ms, with no animation when reduced motion is on.
- Black at the bottom when I play Black.
- Don't use chess.com's piece images, sounds or other assets. Use the supplied pieces.

**The move line is the signature element.** The moves so far read like a sentence, with a blank where my next move goes: `4. Nxd4 Bc5 5. ____`. A wrong move appears struck through in the blank. An announced Black mistake appears in the mistake colour with its mark. When a line is too long for the screen, shorten the earliest moves to "…" and always keep the last three full moves and the blank visible. Tapping "…" shows the whole line.

**Phone (the main target)**

- Design for 360 to 430px wide. The board spans the full width. Explanation below it, buttons at the bottom within thumb reach.
- During training nothing scrolls, including at 375x667 with the longest explanation. Text can shrink slightly, but the board must not move between states.
- Use `100dvh` and safe-area insets. The page must not scroll, zoom or bounce while I drag a piece. Touch targets are at least 44px.

**Desktop:** from 900px, board on the left and panel on the right, as in `design/desktop.png`. Arrow keys step through the line, `H` gives a hint and `R` retries.

**Accessibility:** every square is reachable by keyboard and labelled ("e4, white pawn"). Moves and explanations are announced. Never rely on colour alone.

## Phases

**Phase 1: Scotch trainer.** Build script, position graph, board, Learn, Drill, Punish (both stages), explanations, all 72 Scotch lines, local progress. The home button says "Practise" and starts a mixed drill, because nothing is scheduled yet. Leave the Caro-Kann off the home screen rather than showing something I can't use. Deployed to Vercel.

**Phase 2: Review and depth.** FSRS scheduling, Review mode, the home button changes to "Train N due lines", installable PWA with offline support, a simple progress view showing learned lines per level and my most-missed positions. Then widen the pool of Black mistakes: for each Scotch position, find moves that amateurs often play and that lose at least 80 centipawns. Get frequencies from Lichess data (the opening explorer API or the open database). Check the current API docs for host, authentication and limits first, and only use it at build time. Show me the proposed additions before merging them.

**Phase 3: Caro-Kann and sync.** The 12 Caro-Kann lines, playing Black, and its card on the home screen, then Supabase sign-in and sync with row-level security.

**Phase 4: Free play.** I pick a colour and just play. The opponent chooses moves by how often amateurs play them, so I might get a Scotch, or have to defend an Italian. Once out of book, the engine picks the opponent's moves at a level I choose. After each of my moves, tell me if there was something clearly better and why, including in positions I've never studied. Design the position graph and explanation code so this is possible, but don't build it yet.

## Done means

Check these yourself before telling me phase 1 is finished:

- [ ] Every line in `repertoire.json` can be played from start to finish by an automated test
- [ ] Every legal move in every trained position gets a specific explanation, and tests cover the four errors listed above
- [ ] In a hidden punish drill, a test confirms the title, start point, timing and markup match a normal drill until I move
- [ ] 2.f4, 3.Bc4 and 5.Nxc6 are named and not counted as misses, and 3.h3 is described as slow but not counted as a miss
- [ ] Every repertoire move is accepted, including 4.d5 against 3...Bd6 and 11.Ne4 against 10...d4
- [ ] After 5.Be3 Nf6, both 6.Nxc6 and 7.Bxc5 are required and explained
- [ ] The 4...Nge7 5.Nc3 g6 trap plays through to 10.Bh6 mate
- [ ] Screenshots at 375x667, 390x844 and 1280x800 match the designs, with no scrolling during training
- [ ] Dragging and tapping both work with touch input in a WebKit browser test
- [ ] The longest line fits at 375x667 with its longest explanation

For phase 2, also check that training works offline after the first load.

If anything here conflicts or a line looks wrong, tell me instead of quietly working around it.
