# Working with an AI agent without wasting time, tokens or money

How the agent works on the product from the foundation phase on. Every rule here exists because breaking it cost
a real project hours, a day of tokens, or money.

## The change loop

1. **One change, one branch, one PR.** Branch `<type>/<short-name>` from an up-to-date `origin/main`, in its own
   worktree when other work is in progress (`git worktree add ../<repo>-<name> -b fix/<name> origin/main`).
   Never work inside the user's own running install.
2. **Targeted checks first, the full suite once.** Run the tests the change touches, then the full suite once
   before pushing. Only one full test run at a time on the user's machine: parallel runs have pushed a
   workstation to 99% memory.
3. **Push and open the PR** with `templates/pull-request.md`: what changed and why, the checks run, how it was
   verified on real input, and what the owner does after merging.
4. **One review.** One AI review pass (or the review bot's). Fix only critical findings: data loss, data leaking
   between users, security holes, crashes of unattended work, wrong results. Note the rest in the PR and move on.
   Looping reviews "until clean" has burned ten rounds on one PR.
5. **CI green.** If CI can't run (billing, outage), say so in the PR. Never move CI onto the user's daily
   machine.
6. **The user says merge.** Merging, deploying, writing to production and creating secrets are the user's calls.
   An earlier "merge when done" covers only the PR it was said about.
7. **Deploy and verify live.** After merging, every service gets the new code (automatically, or the one command).
   Check the live site does the new thing, then remove the worktree.

## Before building anything visible

- **Mockups first.** For any screen, page, email or video, show two or three cheap directions (a sketch, a static
  HTML page, a single frame) and let the user pick. Full builds that are rejected on first view are the most
  expensive kind of waste.
- **One sample before a batch.** One email before the campaign, one video before the series, one page before the
  set of twenty.
- **Real output beats templates.** Marketing shows the product doing the real job.

## Plans for multi-PR work

Write a plan file first (`templates/plan.md`) when work spans more than one PR. Name files and functions, say what
failed and why, give each PR a "done when", and list the owner-only steps with exact commands. A precise plan lets
a fresh session execute it in one pass, while a vague one gets re-derived (and re-paid for) every session. Keep at
most two PRs stacked, and never delete a branch other PRs are based on.

## Keeping context small

- **`pulga status`** is the entry point of every session: a dozen lines instead of re-reading the repo.
- Read a reference file only for the decisions being made now. `pulga phase` already prints the options.
- Memory holds decisions, preferences and pointers. Never a changelog: git has it.
- Search before reading. Read the part of a file you need, not the whole file.
- Don't re-derive decisions the user already made, and don't re-run reviews, probes or test suites whose output
  you already have.

## What only the user does

Create accounts and enter payment details. Approve spending. Set secrets on hosts. Write to production data.
Deploy (unless they delegated it). Merge. Post publicly or send to real people. Make anything public. For each
one, add an owner task (`pulga task add "<exact step>" --owner user`) with the exact command or script, and keep
working on what doesn't depend on it.

## Machine quirks that cost time (Windows)

- Names differing only by case are the same name: `Button.tsx` next to `button.ts` makes `import './button'`
  resolve to either one. Give modules distinct names.
- Git Bash can report a single CPU to Node tools, which then run serially. Run heavy builds from PowerShell.
- A file held open by a sync client or antivirus makes renames fail for a moment. Retry atomic replaces (pulga
  does).
- `curl -w %{http_code}` in some Git Bash builds prints `000`. Read the status from `-D -` headers instead.
