# Learning support

What the page offers besides the terminal, and what each part does and does not do.

## Guided and Challenge

A switch in *Settings and tools*. It changes what is shown first, never the puzzle.

- **Guided**: the concept, command and documentation lists are shown; hints are one click away.
- **Challenge**: only the objective, where you are, the terminal and the submit box. The study aids are one click away ("Show the study aids"), as are the hints and the solution.

Both modes accept exactly the same code, keep the same Linux permissions, and show the same debrief after you finish. Opening the study aids in Challenge mode is only noted in the event log, without judgement.

## Hints, solution, debrief

Three hints, shown one at a time. The solution has its own button and a confirmation. Asking costs nothing, loses nothing and is never described as failure. After you solve a level or reveal its solution the debrief explains why it works, what each argument does, what the common mistakes print (the debrief's examples were run for real in the test suite) and other ways that also work.

## Paper cards

After a level you can copy a reflection card: Goal, Evidence, Command, Why it worked, Mistake, Next test, Defensive lesson, plus two questions. There is also an investigation card with six questions, available at any time. They are plain text to copy onto paper. The page has no notes editor and keeps nothing you write; there is no export.

## Explain this error

Paste lines from the terminal (up to 4000 characters) and the page looks them up in a table of known messages. It shows what the message means and which checks tell the possible causes apart. It does not store or log what you paste. A message that several different causes can print (a bare "Permission denied", for example) is marked as such and no single cause is named. A message that is not in the table is reported as not recognised; nothing is guessed.

## Retry with the explanations hidden

After a solve you can retry the level in one of two styles. The level is put back to its starting state (same credentials), the study aids, earlier hints, the debrief and the cards stay hidden until you submit the code again. *Closed-notes recall* and *realistic practice* are labels you choose for yourself; neither is enforced. Using hints or the solution during a retry is recorded without judgement. Your earlier solve, hints and times are never overwritten; every retry adds a row to the history.

## The record

*Settings and tools → Your record* lists what happened: solves, hints shown, solution reveals, retries (and how many used no help), and an outside-help flag that only you can set. It says what happened. It is not a measure of what you understand, and the word "mastery" is not used anywhere.

## Review suggestions

When you open the app, levels solved at least 1, 3 and 7 days ago (adjustable, 0–365 days) are offered back once per step. Finishing a retry, or pressing "I looked at it again", marks the steps that were due as done. Nothing is sent anywhere; the list is computed when the page asks for it. They can be switched off. This is a practical reminder, not a claim about an optimal schedule.

## Database versions

Progress lives in SQLite. When a new version of the app needs a different table layout, the database is copied to `/data/backups` (as `…pre-migrate-vN…`) before anything changes. A failed migration is rolled back; a database written by a newer version is refused and left untouched.
