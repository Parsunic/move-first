# Where the Ponziani lines come from

There are 57 lines, from three places:

- **Video**: GothamChess, ["The BEST Beginner Chess Opening"](https://www.youtube.com/watch?v=TemLSMDKSMw) (11 March 2023).
- **Trainer**: a personal Ponziani trainer built around that video, a single HTML page that isn't part of this repository. It marks each lesson as from the video or as its own engine-checked extra.
- **Gap**: replies neither of them covers, chosen and checked with Stockfish.

A line marked Video starts from the video's moves, but its later moves can be the engine's. All the explanations, names, levels and scores are this project's, not the presenter's. The app doesn't read this file.

## How the lines were checked

Every line was scored with Stockfish 19 at depth 18, like the Scotch. Four mistakes whose cost was within 15 centipawns of a mark's limit were scored again at depth 22, and those numbers are the ones stored: `beginner-punish-01`, `beginner-punish-04`, `beginner-punish-09` and `intermediate-punish-05`.

- A mistake that costs under 90 centipawns is `?!`, under 250 is `?`, and anything more is `??`. These limits fit the marks the Scotch lines already had.
- A line is a `punish` line when Black's defining move costs 90 or more, or costs less but gives you something concrete to win.
- Every position was then scored for the app at depth 18, and the best moves again at depth 22.

## Illustrative lines, not games

Every line is a teaching variation. Black's replies are examples, not forced moves, and some of Black's later moves are mistakes too.

`advanced-punish-03` follows moves 1 to 10 of the video's second game. `advanced-punish-06` follows moves 1 to 10 of its first game. The rest of both games isn't taught: it turns on later mistakes, not on the opening.

## Good to know

- 3.c3 itself scores about half a pawn below 3.Bb5. The Ponziani is playable, not the engine's choice.
- `beginner-punish-10` differs from the trainer. After 8...O-O it castles, which gives away about two and a half pawns. The line plays 9.e5 instead, which the trainer mentions as a sharper option.
- `advanced-main-01` is a real gambit, and `advanced-main-02` scores about half a pawn better for Black.
- `advanced-main-11` answers 4...Qd7, which neither the video nor the trainer covers. Its White moves are the engine's first choices at depth 20, and it ends about a quarter of a pawn better for White.
- `advanced-main-04`, `05` and `06` are about level.
- 6.Bb5 in `advanced-punish-03` costs 75 centipawns, under the build's limit of 100. 6.Bc4 is stronger and has its own line, `intermediate-punish-05`. The line keeps 6.Bb5 because the trap needs it.
- After 5...Bb6 6.Nc3 Nf6 7.e5 Ng4 8.h3 Nh6, the video plays 9.Bxh6 gxh6. Our notes on the video give only ideas after that (d5, Bc4 and Qb3), not an exact order. `intermediate-punish-09` teaches it, and its moves from 10.d5 on are the engine's: 10.d5 Ne7 11.d6 keeps about four pawns, while 11.Bc4 at once keeps less than two.
- 9.d5 isn't the video's move. It scores about two pawns better than 9.Bxh6, so `intermediate-punish-02` plays it. Each line accepts the other's move, and both say that 9.d5 is stronger. `crossovers.json` marks 9.Bxh6 as `weaker`, which lets it past the build's limit of 100 centipawns.
- The video's first game goes 6...Nd5 7.Bc4 in the 5...Qe7 line, and its review calls 7.Bc4 less accurate. The engine agrees: it keeps about half a pawn, and 7.Nc3 keeps nearly two. `advanced-punish-06` teaches the game's exact moves up to 10.O-O, with nothing added. The mistake it punishes is 7...Qb4+; 7...Nb6 is better for Black.
- 7.Nc3 isn't from the video's game. `advanced-punish-04` plays it. Each line accepts the other's move, and both say that 7.Nc3 is stronger.
- That game went on 10...Be7 11.Bd3. 10...Be7 is a serious mistake, and 11.b4 is much stronger than 11.Bd3. The video's review mentions 11.b4 as a computer suggestion.
- `intermediate-punish-04` runs on to 11.Bxe4, as the video does.
- `intermediate-main-05` castles one move earlier than the trainer. The trainer's order, 8.h3 Bh5 9.O-O, costs 75 centipawns at the end.
- `advanced-punish-01` stops before 11.bxa8=N+, because line replay and the tests always promote to a queen.

## Left out

- Rare or poor third moves such as 3...a5, 3...h5, 3...Nh6, 3...g5 and 3...Rb8. Free play still explains them.
- 4...d5 after 3...f5, and a few quiet fourth moves after 3...Nf6.
- How often each reply happens. There are no amateur game counts for the Ponziani yet, so replies keep the order of the lines and show no percentages.

The trainer's lines without 3.c3 (2...d6, 2...Nf6, 2...f6, Sicilian, French, Caro-Kann and Scandinavian) don't fit, because every drill in an opening starts after the same five half-moves.

## Line by line

| Line | Trainer id | From |
|---|---|---|
| `beginner-main-01` | `core` | Video |
| `beginner-main-02` | `nf6-exd4` | Video |
| `beginner-main-03` | `nf6-nxe4` | Video |
| `beginner-main-04` | `d6-be7` | Video |
| `beginner-main-05` | `x-g6` | Trainer |
| `beginner-punish-01` | `x-a6` | Trainer |
| `beginner-punish-02` | `x-b6` | Trainer |
| `beginner-punish-03` | `x-qf6` | Trainer |
| `beginner-punish-04` | `bc5-hold` | Trainer |
| `beginner-punish-05` | `t-fork-e4` | Video |
| `beginner-punish-06` | `t-bb5` | Video |
| `beginner-punish-07` | `t-fork-b4` | Video |
| `beginner-punish-08` | `d5-dxe4`, `t-pinned` | Video |
| `beginner-punish-09` | `x-be7` | Trainer |
| `beginner-punish-10` | `bc5-bb4` | Video |
| `beginner-punish-11` | `bc5-bb6` | Video |
| `intermediate-main-01` | `nf6-qe7` | Video |
| `intermediate-main-02` | `nf6-ne4` | Trainer |
| `intermediate-main-03` | `nf6-nxe4-ng6` | Trainer |
| `intermediate-main-04` | `nf6-nxe4-nb8` | Trainer |
| `intermediate-main-05` | `d6-exd4` | Trainer |
| `intermediate-main-06` | `d5-qd5` | Trainer |
| `intermediate-main-07` | `x-nge7` | Trainer |
| `intermediate-punish-01` | `x-f5` | Trainer |
| `intermediate-punish-02` | `t-kingside` | Video to 8...Nh6, then engine |
| `intermediate-punish-03` | `t-discover` | Video |
| `intermediate-punish-04` | `t-discover` (decline) | Video |
| `intermediate-punish-05` | `d5-nf6` | Video |
| `advanced-main-01` | `nf6-bc4` | Video |
| `advanced-main-02` | `nf6-nxe4-bc5` | Trainer |
| `advanced-main-03` | `nf6-d5` | Trainer |
| `advanced-main-04` | `d5-f6` | Video |
| `advanced-main-05` | `d5-bd7` | Video |
| `advanced-main-06` | `d5-nf6-bd6` | Trainer |
| `advanced-punish-01` | `t-under` | Video |
| `advanced-punish-02` | `t-c7` | Video |
| `advanced-punish-03` | `t-bxc6` | Video |
| `advanced-punish-04` | `nf6-qe7-nd5` | Trainer |
| `beginner-main-06` | none (5...Nf6) | Gap |
| `beginner-punish-12` | none (3...h6) | Gap |
| `beginner-punish-13` | none (3...Bd6) | Gap |
| `beginner-punish-14` | none (4...Bg4) | Gap |
| `beginner-punish-15` | none (5...Ng4) | Gap |
| `intermediate-main-08` | none (6...d5) | Gap |
| `intermediate-main-09` | none (4...exd4) | Gap |
| `intermediate-main-10` | none (5...Qd6) | Gap |
| `intermediate-punish-06` | none (3...Qe7) | Gap |
| `intermediate-punish-07` | none (3...f6) | Gap |
| `intermediate-punish-08` | none (4...e4) | Gap |
| `advanced-main-07` | none (4...Qd6) | Gap |
| `advanced-main-08` | none (5...Nxe4) | Gap |
| `advanced-main-09` | none (7...bxc6) | Video |
| `advanced-main-10` | none (4...Qf6) | Gap |
| `advanced-punish-05` | none (9...Qxb5) | Video |
| `intermediate-punish-09` | `t-kingside` | Video to 9...gxh6, then engine |
| `advanced-punish-06` | none (7...Qb4+) | Video, exact to 10.O-O |
| `advanced-main-11` | none (4...Qd7) | Gap |
