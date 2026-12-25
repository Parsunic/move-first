# How the app teaches, and why

What the research says, what the app does about it, and where we are only guessing.
"Abstract" means we read the paper's summary, not the full paper.

## What the app does

| Idea | In the app | Based on |
|---|---|---|
| Be shown it, then recall it | A new line is shown move by move, then you play it from memory straight away. Nothing is asked before it has been taught. | Practice testing is one of the ten techniques reviewed in [Dunlosky 2013][dunlosky] (abstract) |
| Get it right once, then come back another day | One correct run finishes a new line. It returns the next day. | [Vaughn 2016][vaughn] (abstract): the benefit of extra correct answers on the first day didn't last once people relearned in later sessions |
| Finish a session by getting it right | A line you miss in a review or practice session comes back once at the end. | Relearning to one correct answer, as in the same study |
| Reviews spread out | Each position has its own schedule from [FSRS][fsrs]. You see it again when your chance of remembering it falls to about 90%. | [Kang 2014][kang] (abstract): growing gaps matched equal gaps on the final test, and kept recall higher all through training |
| Mastery fades | A line goes from Learned to Fading when one of its positions is due. A review brings it back. | Follows from the schedule |
| Main line first, then branches | You go down one line, then return to the last fork you know. | Common advice in opening courses. We found no study that compares orders |
| Mix it up later | Reviews shuffle lines, openings and mistakes. | [Carvalho 2014][carvalho]: mixing helps to tell similar things apart. It isn't about chess, so this is a guess that it carries over |
| A reason for every move | One sentence per move, and a specific reason for every wrong one. | Coaches agree on this. "Why" questions are also among the techniques in Dunlosky 2013 |
| Names for lines | Every line has a name. | [Lupyan 2007][lupyan] (abstract): labels helped people learn new categories, even nonsense labels. Not about chess |

Studying one opening closely also seems worth it. In [Bilalić 2009][bilalic] (abstract), experts remembered and
solved positions from their own openings about as well as players one standard deviation stronger.

## How mastery is worked out

Every answer is saved, and everything else is worked out from those answers. See `src/core/memory.ts`.

- **Grades:** right first time is "good". Right with a hint, or after another sound move, is "hard". A miss or "Show move" is "again".
- **Strength of one position:** `stability / (stability + 10) × recall³`. Stability is how many days until recall drops to 90%. The formula is ours, picked so the bar reaches half at ten days and fades where you can see it. It only draws the bar. FSRS decides when reviews happen.
- **Strength of a line:** its weakest position.
- **Learned:** every position right, without help, on two different days, and nothing due.
- Repeating a line on the same day adds almost nothing.

## Names

Real names come from the [Lichess opening list][names] (public domain), and the build checks that the line really reaches that opening.
Most lines have no real name, so we made up nicknames that point at the idea: "The Trapdoor" is a discovered attack.
Nicknames are shown in quotes so nobody mistakes them for theory. They live in `content/<opening>/names.json`.

## Ideas not built yet

- Asking for the plan as well as the move: "What is White trying to do here?"
- Ordering branches by how often they happen in real games. This needs Lichess data, and its opening explorer now asks for a login.
- A limit on new lines per day, if reviews start to pile up.

[dunlosky]: https://doi.org/10.1177/1529100612453266
[vaughn]: https://doi.org/10.3758/s13421-016-0606-y
[kang]: https://doi.org/10.3758/s13423-014-0636-z
[carvalho]: https://pmc.ncbi.nlm.nih.gov/articles/PMC4141442
[lupyan]: https://doi.org/10.1111/j.1467-9280.2007.02028.x
[bilalic]: https://doi.org/10.1111/j.1551-6709.2009.01030.x
[fsrs]: https://github.com/open-spaced-repetition/ts-fsrs
[names]: https://github.com/lichess-org/chess-openings
