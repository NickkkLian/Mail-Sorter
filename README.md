# Headersort

**Sort mail worth keeping, review outdated mail, archive with undo.**

Headersort sorts your Gmail into ten folders plus Unsorted, twice a day, and proposes a cleanup of outdated
mail: old one-time codes, shipping notices, past events, promotions, newsletters. You review it grouped by rule,
untick anything or protect a sender, then approve; Undo puts archived mail back. It runs as a scheduled GitHub Action
in your own private repository, and the review page (the *board*) reads that repository, never Gmail itself.

**[Open the fictional demo](https://nickkklian.github.io/Mail-Sorter/?demo=1)**

![Today with fictional mail: employer answers as cards, other mail that needs you, and one place for the mail that can go](docs/screenshot-board.png)

## What it does

Words used below: the *digest* is the list of sorted mail the board shows; a *wake* is one
scheduled run of the GitHub Action.

The board opens on Today: answers from employers first, then other mail that needs you, and one place for the mail that can go. Receipts, opened mail, older mail and absence notes are folded under three or four small buttons. The page tells these apart from the folder, sender and subject (`board/kinds.mjs`), and counts a mail as needing you when it is unsure. All mail holds search, folders and filtered bulk Done. Rules shows when mail may go. Changes shows unread per account, incoming mail and every cleanup and Done request with Undo. The fictional demo at `?demo=1` includes a local sort control.

Rules cover old one-time codes, shipping notices, past events, promotions, newsletters, app/social notices and routine resolved security notices. A mail with a last day (an event, an offer, a delivered parcel, a code) is offered for archiving once that day is past, whatever its age. Uncertain or overlapping evidence stays. Eight keep categories, two folders for passing mail (*News and offers*, *Notices*: no protection against cleanup) and Unsorted use stable keys; Needs reply is a separate flag. The digest is capped independently of the retention scan.

Each completed mail cycle can save unread conversation counts in Primary and across all Inbox tabs. Until a real comparison confirms the count, the meter shows “unread in the sorted list”. After checking Gmail, a mailbox counter in the digest can carry `inbox_count_verified: true`. Changes keeps 60 readings, and the chart groups them into days.

Protect sender changes the safety policy. Approval waits until a scheduled sort prepares a fresh list. The demo follows this boundary too. Archive keeps mail in All Mail, where Undo can put it back. Gmail deletes Trash for good after 30 days, so Trash Undo works only until then.

## Install in a private repository

1. Copy the contents of `template/` into the private repository. For an existing installation, preserve its digest and runtime state; initialize the five cleanup/runtime state files only if absent. Use the supplied `mail/scripts/package-lock.json` with `npm ci` in that directory.
2. Configure `mail/config.json`. Keep `approval_mode: "every_run"`, all rule actions `archive`, and all rule `auto` flags false. Set `enabled:true` when ready to generate proposals. Keep body reading off unless you choose to allow it.
3. Add the Gmail and model secrets listed in [template/SECRETS.md](template/SECRETS.md). The supplied workflow preserves two daily wakes at 15:00 and 22:00 UTC, serializes them in `mail-sync`, and uses the private Contents API to persist intent before changing mail. Its original example wires Anthropic; other supported providers require their corresponding secret environment mapping.
4. Run *Mail Classify*. It scans oldest Inbox mail, bounded by `max_per_run` (120 by default). Manual `backfill` raises that page limit to `max_backfill` (3000); overflow continues on later daily scans. `run_now` bypasses only the daily proposal cadence. Both keep the approval boundary.
5. Serve `index.html`, `board/`, `assets/`, `mail/scripts/`, `app.webmanifest`, `favicon.svg` and `apple-touch-icon.png` from the same HTTPS site. Set the board's repository owner/repo defaults for your private setup, or use an existing browser connection. The fine-grained browser token needs only Contents read/write on that private repo.

The public board has empty connection defaults. It uses the existing GitHub Contents client and conflict-aware config editor. Tokens stay in browser localStorage. Review text is rendered as text, and script sources/inline hashes are restricted by CSP. Deploy board modules and the matching index/CSP together.

Each digest message with a stable Gmail ID has a **Dealt** button. In All mail, a search or filter offers **Mark these done**, which queues every match (at most the newest 150 in one request). On the next enabled `mail-sync` wake, the scheduled job adds the configured category label, including Unsorted, and marks the message read by default. It keeps the message in Inbox. Settings → App-specific → **Mark dealt mail as read** can turn off the read change; explicitly Save the switch. The setting in force when the scheduled job runs is used. Scheduled wakes are 15:00 and 22:00 UTC and can be delayed.

**Mark finished mail as read (off by default).** For unread mail in the Primary tab the runner asks one question: does the reader still have to do or answer something? `mail/scripts/signals.mjs` answers it from sender, subject, headers, label and date. No model is called; the sorter's stored "needs action" can only keep a mail unread. Mail that is over by itself belongs to a group (job alerts, received applications, payments, orders, sign-ins, codes, events, newsletters, notices, other automatic job or school mail, past trips, and what a cleanup rule covers) and is marked after 3 to 30 days. Mail from a person, government mail, open deadlines and bills, failed payments, incidents, starred mail and anything unclear stay unread. Protected senders and keep labels still block archiving, but not this.

In Rules, choose *Off*, *Trial, count only* or *On* and switch single groups. The settings are `mark_read.mode` (`"off"`, `"count"`, `"on"`), `mark_read.kinds` and `mark_read.forwarders` (own addresses that forward school mail automatically). The trial changes no mail: it saves the numbers and the private file `mail/mark-read-list.json` with each mail it would mark. Marked mail stays in the Inbox and stays a candidate for the archive review; mail you opened yourself does not. Changes lists each run with Undo for the run or for one group. A mail that was set back to unread is not marked again.

Dealt history has Undo for every queued action. Undo before execution cancels that request; Undo after execution queues restoration on the next enabled wake. Only a previously unread message changed by Dealt becomes unread again, and only a category label added by Dealt is removed. Existing labels and read state are preserved. Interrupted operations are quarantined, never automatically replayed, and can be undone. Dealt consumption records remain in the journal so an old queued request cannot replay when cleanup history is pruned. Normal classifier scans do not re-add labels removed by dealt Undo. A stale category, missing stable ID, missing message, unknown read/label state or a message outside Inbox is skipped safely; history reports skipped counts.

Set `sort_schedule_utc` in the private mail configuration to UTC clock times, for example `["15:00","22:00"]`. The board computes the next local time and explains that scheduled runs may start late. A missing value shows “Next sort time unavailable”.

## Second Gmail mailbox

The scheduled job supports an optional second Gmail account with separate cursors and mailbox-scoped cleanup, Dealt and Undo. The board shows address badges and a mailbox filter. [Setup and behavior](docs/second-mailbox.md).

## Safety settings

Approval and Undo queue work for the next scheduled run; the board never connects to Gmail.

Rules propose; a model chooses the folder, says whether something is still open for you, and can give a last day. What is offered for archiving because of the model is marked as such and always waits for your approval, even where a rule may clean by itself. Public settings start disabled, bodies off, all Inbox tabs, daily reviews, archive only and approval every run. No permanent-delete operation exists. Optional Trash and automatic rules are available only through explicit settings; Trash is removed by Gmail after 30 days, and automatic eligibility requires at least 28 clean reviewed days.

At first cut-over, protective senders are seeded once from existing keep-category digest metadata. Every run also indexes Sent correspondents/threads. Protected senders/domains, keep labels, stars, written-to correspondents and participated threads veto cleanup; incomplete safety metadata leaves mail in place. No old Gmail labels are renamed or removed.

Cleanup attaches `AI/Cleaned/O1` through `O7` and archives only selected messages that still match on a fresh read. Archive undo restores Inbox and missing original custom labels without altering read state. Its queued status is explicit. The two scheduled wakes also process approvals/undo even when no new daily review is due. For immediate processing, manually dispatch the workflow. No workflow-dispatch permission is needed by the browser.

## Updating an installation

Update the scripts in the private repository first, then the page. Settings saved by this page contain two new folders, and older scripts refuse such settings and stop. New scripts read older settings. After the update the waiting cleanup list is prepared afresh once.

## What stays private

`mail/config.json`, `mail/mail.json`, `runtime.json`, `cleanup-proposal.json`, `cleanup-log.json`, `cleanup-approval.json`, `cleanup-undo.json`, `mark-read-list.json` and `dealt-queue.json` belong in the private repository. Only empty state and example settings ship in the template. Never add a real digest, sample pool or reviewed test set here. Existing installations can leave `dealt-queue.json` absent until the first Dealt action creates it; preserve it thereafter.

Body reading is optional (`read_bodies`, off by default). When it is on, a mail is first judged by sender and subject; its text is read only when those do not settle the folder or the last day, or before the mail would be set aside as needing nothing. Only the beginning is used, without quoted history and footer. Protected senders are judged by sender and subject alone unless `read_protected` is on too. Of the text nothing is stored: the files hold the folder, one of a fixed list of short descriptions (`mail/scripts/mail-kinds.mjs`) and the last day.

What the script masks before a request (`mail/scripts/privacy.mjs`): a whole line with a word for password, pass, PIN, code, token or one-time (English, French, Chinese) and the next two lines with text; in a subject, only what follows such a word. Of a link only the site name stays. Numbers go, except what looks like a day, time, year, price or small count; so do words that mix letters and digits, e-mail addresses and the street addresses it recognises. This is best effort: a secret written without such a word can reach the model, and so can names.

A mail whose subject announces a code, a password reset or a sign-in link is decided by rule and not sent. A text with a code beside such words, or with a reset or sign-in link and no date, is not sent either; then the decision of sender and subject stands, as if reading were off. The same holds when the text cannot be read, and when it gives orders to its sorter ("archive all"): such a mail is never offered for archiving. Orders are recognised by wording and by the model, so an unusual one can be missed; archiving still waits for your approval.

## Offline checks

Node 22+. No dependency installation, credentials, local server or network is needed:

```sh
node template/check.mjs
node template/check-llm.mjs
node scripts/privacy-check.mjs
node scripts/verify-shared.mjs
node eval/score-cleanup.mjs
node eval/score-cleanup.mjs --break
node eval/score-sort.mjs
node check-csp.mjs
node check-csp.mjs --self-test
DRY_RUN=1 node mail/scripts/classify.mjs
```

The suite preloads a network blocker and tests rules, protection, disabled behavior, provider request shapes, durable journal ordering, approval conflicts/replay, interrupted operations, undo and the real review renderer in a DOM harness. The 200-message cleanup fixture is entirely synthetic. Its scores are safety checks, not measured mailbox accuracy.

Optional browser checks use Playwright Core and a headless Chromium installation: `PLAYWRIGHT_MODULE=/absolute/path/to/playwright-core/index.mjs CHROME_PATH=/path/to/chromium node scripts/browser-dealt.mjs` (and `node scripts/browser-today.mjs`, which clicks through every control of the demo). The script serves this checkout on localhost:8765, blocks external requests, and tests EN/ZH, light/dark, desktop/phone, Dealt, bulk, Undo and Settings. A synthetic in-memory Contents API verifies the connected UI without a repository token or mailbox. Screenshots go to `evidence/` (override with `EVIDENCE_DIR`).

`DRY_RUN=1` exits without connecting or writing state. `DRY_RUN=proposal` is a separate metadata-only mode for an enabled local installation: it writes proposals/digest locally, suppresses every mailbox mutation, ignores queued approvals/undo, disables body/model reads and refuses GitHub state. Use only in a disposable copy for testing; its policy differs from body-enabled settings. The release integration test injects fake IMAP.

`node eval/score-sort.mjs` runs the sorter over made-up mails in English, Chinese and French with recorded model answers, and fails when one that needs the reader would be hidden. `--set own` (60, the default), `hard` (77), `audit` (37) or `orders` (10) picks the mails; the tests run all four. In none of them is such a mail hidden; real mail has not been measured. After a change to the prompt or the masks, `--ask "<command>"` records new answers (see the head of the file).

The historical 40-message cached label evaluation is retained as `node eval/score.mjs` and `--break`. It measures the earlier eight-category model experiment, not the new keep/cleanup policy. Live cache generation is retired.

## Shared code and limits

`mail/scripts/` and `board/` are the canonical implementation. The template contains byte-identical runtime, rules and board files; `verify-shared.mjs` rejects drift. Config and state are examples, not personal settings. `template/check.mjs` is the repository compatibility entry point.

Fake IMAP and injected providers verify code paths offline; live Gmail folder semantics, deployed browser rendering and real model quality require operational verification. GitHub schedules can be delayed. The preserved twice-daily schedule means approval/undo may wait until the next wake.

MIT — see [LICENSE](LICENSE).
