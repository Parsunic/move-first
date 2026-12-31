# Where the Ponziani lines come from

There are 140 lines, from four places:

- **Video**: GothamChess, ["The BEST Beginner Chess Opening"](https://www.youtube.com/watch?v=TemLSMDKSMw) (11 March 2023).
- **Trainer**: a personal Ponziani trainer built around that video, a single HTML page that isn't part of this repository. It marks each lesson as from the video or as its own engine-checked extra.
- **Gap**: replies neither of them covers, chosen and checked with Stockfish.
- **Audit**: replies that people really play, found by counting games (see below), with Stockfish's answer. Where one of these comes from the video, the table says so.

A line marked Video starts from the video's moves, but its later moves can be the engine's. All the explanations, names, levels and scores are this project's, not the presenter's. The app doesn't read this file.

## How the lines were checked

Every line was scored with Stockfish 19 at depth 18, like the Scotch. Four mistakes whose cost was within 15 centipawns of a mark's limit were scored again at depth 22, and those numbers are the ones stored: `beginner-punish-01`, `beginner-punish-04`, `beginner-punish-09` and `intermediate-punish-05`. The 83 lines added after the audit follow the same rule.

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
- The Qa4+ fork of king and b4 bishop wins a piece only while nothing guards b4. If a knight can come back to c6, it blocks the check and guards the bishop. Then Qxb4 loses the queen, and dxc6 is the move. `beginner-punish-17` drills that, `beginner-punish-37` drills the pawn block ...c6, where Qxb4 still wins, `beginner-punish-07` says it for its own position and move numbers (9...Nc6 10.dxc6), and `beginner-main-15` shows Black's best defence, 7...Bxc3+, where there is no fork.
- 3...Nf6 4.d4 d6 and 3...d6 4.d4 Nf6 are one position. `beginner-main-07` teaches the first order by name. `beginner-main-14` does the same for 5...Nf6 6.Nc3 Bg4.
- Some new lines take a move that isn't the engine's first choice because it is simpler: 9.Bxh6 in `intermediate-punish-17` (31 centipawns below 9.Bg5), and 9.h3 and 10.Bxh6 in `intermediate-punish-35` (58 below 9.Ng5 and 36 below 10.Bg5). White stays more than two pawns ahead by the engine's count each time. No other move in the 83 added lines is more than 30 below the engine's best.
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

## How often Black plays each reply

The counts come from the [Lichess open database](https://database.lichess.org) (CC0), not from an opening explorer. The Lichess explorer needs a login, and this project doesn't use one.

- **What was read.** The first 14 minutes of download of each of four monthly files of rated standard games, `lichess_db_standard_rated_2026-08.pgn.zst` to `2026-11`, streamed and unpacked without saving them. That is the first 2.4 to 2.7 million games of each file, about the first day of each month.
- **Which games count.** As in `scripts/count-games.cc`: no bullet, no bots, at least 10 half-moves, both ratings known. Of those, games whose first five half-moves are e4, e5, Nf3, Nc6 and c3 in any order. Then only games with both players rated under 2000.
- **How replies are counted.** By position, not by move order, at every position of this course where Black is to move, up to half-move 30. Counts are split by Black's rating: under 1200, 1200 to 1599, 1600 to 1999. A reply is stored in `data/amateur-replies.json` when it was played at least 6 times.

| File | Compressed MB read | Games read | Games kept | Ponziani games | Both under 2000 |
|---|---|---|---|---|---|
| 2026-08 | 868 | 2,642,137 | 1,481,260 | 6,381 | 5,960 |
| 2026-09 | 892 | 2,726,589 | 1,701,879 | 7,224 | 6,815 |
| 2026-10 | 894 | 2,730,833 | 1,706,909 | 7,199 | 6,753 |
| 2026-11 | 793 | 2,421,604 | 1,534,241 | 6,456 | 6,048 |
| All | 3,447 | 10,521,163 | 6,424,289 | 27,260 | 25,576 |

What the numbers can and can't say:

- It is a sample of 25,576 games, not every game. The percentages in the app are shares of this sample. The app labels them "of sample" and says how the sample was taken.
- It is one site, and the first day of four months in a row. Weekday, time of day and rating pool can all shift the shares a little.
- A share at move 3 is also a share of all Ponziani games. Deeper down, a share is only a share of the games that reached that position. "Met in" below multiplies the shares along the way, so it is an estimate.
- Ranges are 95% Wilson intervals. With fewer than 30 games at a position the range is too wide to call a reply rare, and this file doesn't.

Third moves in the sample: 3...Nf6 44.8% (11,468), 3...Bc5 26.3% (6,714), 3...d6 11.0% (2,805), 3...d5 7.1% (1,817), 3...f5 2.4% (609), 3...h6 2.3% (600), 3...a6 1.8% (461), 3...g6 0.8% (208), 3...Be7 0.8% (204), 3...f6 0.7% (169), 3...Qf6 0.5% (128), 3...Bd6 0.4% (105), 3...b6 0.4% (104), 3...Nge7 0.2% (49), 3...a5 0.1% (29), 3...Qe7 0.1% (23).

### Which replies got a line

Lines were added from the top of this estimate down. Every reply that was played in about a tenth or more of the games at a position at least 30 sample games reached, and that the estimate puts at 0.29% of all games or more, has a line. So do many others: tricks from the video, natural moves with too few games to judge, and simple ones such as 3...a5. Two groups are still without a line. The first is replies played in fewer than a tenth of the games at their position; the best measured are in the table below, at up to half a percent of games each. The second is 33 replies that are common at their own position (about a tenth of the games or more, at 30 games or more) but come up in an estimated 0.28% of games or less, such as 5...d6 after 3...h6 4.d4 exd4 5.cxd4 (47 of 290 games). Neither group is rare enough to be called super-rare. They are left for a later round.

## Left out

Every game leaves the course at some point. These are the replies without a line that the sample measures best: at least 30 games reached the position. By this estimate none of them is met in more than 0.5% of games. Three of them lose material to one exact move, which free play shows: 6...Qf6 after 3...Bc5 4.d4 exd4 5.cxd4 Bb6 6.Nc3 (7.e5), 7...Ne7 after the same moves and 6...d6 7.Bb5 (8.d5, as in The Pin That Stays), and 5...Be6 after 3...d6 4.d4 Nf6 5.h3 (6.d5). Free play explains all of them with the engine.

| After | Black plays | Games | 95% range | Met in |
|---|---|---|---|---|
| 3...Nf6 4.d4 exd4 5.e5 Nd5 6.Qb3 Nb6 7.cxd4 | 7...Be7 | 3 of 46 | 2.2–17.5% | 0.47% |
| 3...d6 4.d4 Nf6 5.h3 | 5...h6 | 3 of 45 | 2.3–17.9% | 0.41% |
| 3...d6 4.d4 Nf6 5.h3 | 5...Be6 | 3 of 45 | 2.3–17.9% | 0.41% |
| 3...Bc5 4.d4 exd4 5.cxd4 Bb6 6.Nc3 d6 7.Bb5 | 7...Ne7 | 6 of 83 | 3.4–14.9% | 0.34% |
| 3...Bc5 4.d4 exd4 5.cxd4 Bb6 6.Nc3 | 6...Ba5 | 19 of 557 | 2.2–5.3% | 0.33% |
| 3...Bc5 4.d4 exd4 5.cxd4 Bb6 6.Nc3 | 6...Qf6 | 19 of 557 | 2.2–5.3% | 0.33% |
| 3...Nf6 4.d4 exd4 5.e5 Nd5 6.Qb3 Nb6 7.cxd4 | 7...Na5 | 2 of 46 | 1.2–14.5% | 0.31% |
| 3...Nf6 4.d4 exd4 5.e5 Nd5 6.Qb3 | 6...Nce7 | 2 of 56 | 1.0–12.1% | 0.31% |
| 3...Nf6 4.d4 exd4 5.e5 Nd5 6.Qb3 | 6...Nf4 | 2 of 56 | 1.0–12.1% | 0.31% |
| 3...Nf6 4.d4 exd4 5.e5 Ng4 6.cxd4 Bb4+ 7.Nc3 | 7...d5 | 19 of 223 | 5.5–12.9% | 0.31% |
| 3...Nf6 4.d4 exd4 5.e5 Nd5 6.Bc4 Nb6 7.Bb3 | 7...Qe7 | 2 of 47 | 1.2–14.2% | 0.31% |
| 3...Nf6 4.d4 exd4 5.e5 Nd5 6.Bc4 Nb6 7.Bb3 | 7...h6 | 2 of 47 | 1.2–14.2% | 0.31% |
| 3...Nf6 4.d4 exd4 5.e5 Nd5 6.Bc4 | 6...Nf4 | 3 of 85 | 1.2–9.9% | 0.30% |
| 3...Nf6 4.d4 exd4 5.e5 Nd5 6.Bc4 | 6...dxc3 | 3 of 85 | 1.2–9.9% | 0.30% |
| 3...Bc5 4.d4 exd4 5.cxd4 Bb4+ 6.Nc3 Nf6 7.d5 | 7...Nb8 | 8 of 105 | 3.9–14.3% | 0.30% |
| 3...Bc5 4.d4 exd4 5.cxd4 Bb4+ 6.Nc3 Nf6 7.d5 | 7...Bxc3+ | 8 of 105 | 3.9–14.3% | 0.30% |
| 3...d6 4.d4 exd4 5.cxd4 | 5...Bd7 | 46 of 819 | 4.2–7.4% | 0.30% |
| 3...Bc5 4.d4 exd4 5.cxd4 Bb6 6.Nc3 | 6...h6 | 17 of 557 | 1.9–4.8% | 0.29% |
| 3...h6 4.d4 exd4 5.cxd4 | 5...d6 | 47 of 290 | 12.4–20.9% | 0.28% |
| 3...d5 4.Qa4 dxe4 5.Nxe5 Bd7 6.Nxd7 Qxd7 7.Qxe4+ | 7...Qe7 | 6 of 44 | 6.4–26.7% | 0.28% |
| 3...d6 4.d4 Nf6 5.h3 | 5...b6 | 2 of 45 | 1.2–14.8% | 0.27% |
| 3...d6 4.d4 Nf6 5.h3 | 5...Bd7 | 2 of 45 | 1.2–14.8% | 0.27% |
| 3...d6 4.d4 Nf6 5.h3 | 5...g6 | 2 of 45 | 1.2–14.8% | 0.27% |
| 3...Nf6 4.d4 exd4 5.e5 Qe7 6.cxd4 | 6...Ng4 | 18 of 437 | 2.6–6.4% | 0.24% |

Also without a line:

- Third moves seen fewer than 25 times in 25,576 games: 3...b5 (22), 3...g5 (13), 3...h5 (13), 3...Nd4 (10), 3...Na5 (8), 3...Nh6 (8), 3...Nce7 (5), 3...Bb4 (3), 3...Ke7 (1). Each is under 0.15% of games with 95% confidence. 3...h5 was played 13 times.
- Many positions deep in a line that only a handful of sample games reached. Their shares are unknown, not small. Examples: 7...Bd7 or 7...h6 after 3...d6 4.d4 Nf6 5.h3 Be7 6.Bd3 (1 of 2 games each), and 9...Bxc3 after 3...Nf6 4.d4 exd4 5.e5 Nd5 6.Bc4 Nb6 7.Bb3 dxc3 8.Nxc3 Bb4 9.O-O (3 of 7).
- Move orders that reach a taught position but have no lesson of their own, such as 3...Be7 4.d4 d6 (38 of 138) and 3...Be7 4.d4 exd4 5.cxd4 d6 (44 of 85). Recall and free play know these positions, because progress is kept by position.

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
| `beginner-main-07` | none (4...d6) | Audit: the video's 3...d6 position, reached by 3...Nf6 4.d4 d6 |
| `beginner-main-08` | none (5...d5) | Audit |
| `beginner-main-09` | none (5...Be7) | Audit |
| `beginner-main-10` | none (4...Be7) | Audit |
| `beginner-main-11` | none (4...d6) | Audit |
| `beginner-main-12` | none (4...d6) | Audit |
| `beginner-main-13` | none (4...Bg7) | Audit |
| `beginner-punish-16` | none (7...Ne5) | Audit: the video's Qa4+ idea, two moves earlier |
| `beginner-punish-17` | none (7...Nce7) | Audit |
| `beginner-punish-18` | none (6...Bxc3+) | Audit |
| `beginner-punish-19` | none (5...Nxd4) | Audit |
| `beginner-punish-20` | none (4...Bd6) | Audit |
| `beginner-punish-21` | none (5...Bxf3) | Audit |
| `beginner-punish-22` | none (6...Bxf3) | Audit |
| `beginner-punish-23` | none (6...Bxc3+) | Audit |
| `beginner-punish-24` | none (4...Bd6) | Audit |
| `beginner-punish-25` | none (5...dxc3) | Audit |
| `beginner-punish-26` | none (5...Ng8) | Audit |
| `beginner-punish-27` | none (5...Nxe5) | Audit |
| `beginner-punish-28` | none (5...Nxf2) | Audit |
| `beginner-punish-29` | none (4...Be7) | Audit |
| `beginner-punish-30` | none (3...a5) | Audit |
| `intermediate-main-11` | none (7...Bb4+) | Audit |
| `intermediate-main-12` | none (7...d6) | Audit |
| `intermediate-main-13` | none (4...d5) | Audit |
| `intermediate-main-14` | none (4...a6) | Audit |
| `intermediate-main-15` | none (4...Qe7) | Audit |
| `intermediate-punish-10` | none (6...Nge7) | Audit |
| `intermediate-punish-11` | none (6...a6) | Audit |
| `intermediate-punish-12` | none (5...Ng8) | Audit |
| `intermediate-punish-13` | none (5...Na5) | Audit |
| `intermediate-punish-14` | none (4...Nf6) | Audit |
| `intermediate-punish-15` | none (6...Bxc3+) | Audit |
| `intermediate-punish-16` | none (5...Nce7) | Audit |
| `intermediate-punish-17` | none (5...Ng4) | Audit |
| `intermediate-punish-18` | none (6...Nge7) | Audit |
| `intermediate-punish-19` | none (6...Qe7) | Audit |
| `intermediate-punish-20` | none (6...Qf6) | Audit |
| `intermediate-punish-21` | none (5...Nxd4) | Audit |
| `intermediate-punish-22` | none (6...d6) | Audit |
| `intermediate-punish-23` | none (6...Qb4+) | Audit |
| `intermediate-punish-24` | none (6...Nde7) | Audit |
| `intermediate-punish-25` | none (5...Bd7) | Audit |
| `intermediate-punish-26` | none (7...Bd7) | Audit. The lesson also gives the video's 6.Qe2? d3! trap |
| `intermediate-punish-27` | none (4...Bg4) | Audit |
| `intermediate-punish-28` | none (6...Nde7) | Audit |
| `advanced-main-12` | none (8...Bb4) | Audit |
| `advanced-main-13` | none (7...Nb6) | Audit |
| `advanced-main-14` | none (8...e4) | Audit |
| `advanced-main-15` | none (7...Be7) | Audit |
| `advanced-punish-07` | none (10...Be7) | Video: its first game to 10...Be7, then 11.b4, the computer move the presenter reports |
| `advanced-punish-08` | none (8...Qb6) | Video: 11.bxa8=N+ |
| `advanced-punish-09` | none (7...Bc5) | Audit |
| `advanced-punish-10` | none (6...d5) | Audit |
| `advanced-punish-11` | none (6...Nxf2) | Audit |
| `advanced-punish-12` | none (7...Nxe4) | Audit |
| `intermediate-punish-29` | none (7...Na5) | Audit |
| `beginner-main-14` | none (6...Bg4) | Audit: `intermediate-main-05` by another move order |
| `beginner-main-15` | none (7...Bxc3+) | Audit |
| `intermediate-punish-30` | none (5...Ng4) | Audit |
| `intermediate-punish-31` | none (5...Ng4) | Audit |
| `intermediate-punish-32` | none (6...Bxc3+) | Audit |
| `intermediate-punish-33` | none (6...Bxc3+) | Audit |
| `beginner-punish-31` | none (5...dxc3) | Audit |
| `beginner-punish-32` | none (4...Bd6) | Audit |
| `beginner-punish-33` | none (5...Ng8) | Audit |
| `intermediate-punish-34` | none (4...d4) | Audit |
| `beginner-punish-34` | none (4...f6) | Audit |
| `beginner-punish-35` | none (4...f5) | Audit |
| `beginner-punish-36` | none (5...Bxd4) | Audit |
| `intermediate-punish-35` | none (5...Ng4) | Audit |
| `intermediate-punish-36` | none (6...d6) | Audit |
| `beginner-punish-37` | none (7...Ne5) | Audit |
| `beginner-punish-38` | none (5...Ng8) | Audit |
| `intermediate-punish-37` | none (6...Nc5) | Audit |
| `intermediate-punish-38` | none (8...Nxf2) | Audit |
| `beginner-punish-39` | none (8...Nxd4) | Audit |
| `advanced-main-16` | none (7...d5) | Audit |
| `advanced-main-17` | none (7...d6) | Audit |
| `intermediate-punish-39` | none (7...Bg4) | Audit |
| `intermediate-punish-40` | none (6...Ng5) | Audit |
| `intermediate-punish-41` | none (6...d6) | Audit |
| `intermediate-punish-42` | none (7...Na5) | Audit |
