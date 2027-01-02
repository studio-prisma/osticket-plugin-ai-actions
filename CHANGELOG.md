# Changelog

All notable changes to this project are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- New example colour in the accent colour hint, its error message and the stylesheet comment.

## [0.8.5] - 2026-12-30

### Changed

- Semgrep: hash calls that build identifiers, fingerprints and cache busters are marked as
  non-security uses. No change in behaviour.

### Fixed

- **Rules page readable on dark themes.** The steps of a rule had a fixed light background but
  took their text colour from the theme, so light text landed on a light box.
- *Edit*, *Switch off* and *Delete* of a rule are in one row again.

## [0.8.4] - 2026-12-24

### Added

- **Claude Sonnet 5.6**, now the default for new instances. It costs the same as Sonnet 5.5. An existing instance keeps its model until you change it under *Model*.

### Changed

- **The current time moved from the instructions into each message.** Newer Claude models reject a conversation whose instructions changed after they had been thinking, and the clock changed them every minute: with Sonnet 5.6 every second message in a chat failed. If the instructions do change in the middle of a conversation, after an update or a changed setting, the plugin now sends the message once more without the outdated thinking instead of showing an error.

### Fixed

- **Automatic runs no longer stop at describing the change.** The AI agent got the chat's instructions as well: a person sees a preview and decides, ask if something is unclear. Now and then it classified a ticket correctly, asked whether to close it and planned nothing, so the fallback assigned the ticket. Automatic rules now have their own wording in the prompt, the tool descriptions and the tool results: changes run right after the turn, nobody answers, and when in doubt the cautious option goes into the note. The chat and rules in proposal mode are told the same as before.
- **Possible lead tickets can be read again.** *Read related ticket* only knew ticket numbers, but the list of lead tickets gives the model the ticket's ID, so it often got "No such ticket" for a ticket it had just been offered. The value from the list and a number without its leading zeros now work too. Which tickets may be read has not changed.
- **Automatic runs are no longer offered to read possible lead tickets.** That has been blocked since 0.8.2, but the tool still described it.

## [0.8.3] - 2026-12-23

Check your ticket filters before updating: a filter that closes tickets now really keeps them from the AI agent. If it matches more than it should, nobody looks at those tickets any more (docs/RULES.md, *Ticket filters first*).

### Changed

- **A ticket the AI agent put aside waits for its date.** When an automatic run sets a due date and assigns nobody, the fallback no longer assigns the ticket after the wait with "the AI assigned nobody". It assigns it once the due date is reached, with "Time to check" and what the AI said. Tickets with priority High or Emergency don't wait, and neither does a ticket whose due date was cleared.

### Fixed

- **Tickets a filter closed on arrival are skipped again.** In the cron run that fetched the mail, osTicket still handed out the ticket as it was before the filters, so the rule took it for open and called the model. The ticket is now loaded fresh before every run and before a fallback assignment.
- **The send guard's reviewer knows the customer's name.** It didn't, so a plain "Hello Alice" counted as an invented name and held back most harmless automatic replies. The name comes from the ticket owner, letters only and at most 60 characters. Usual courtesy like "we will get back to you", without a time, is allowed explicitly, and *invented* now names what it means: a new date, price, name, contact, link, cause or status, or a claim that something was checked or done. Everything unclear still counts as not ok.
- **The AI agent sees the ticket's current help topic.** The list of topics leaves out the current one, and the ticket facts didn't name it, so the AI agent reported a topic as missing that was already set.

## [0.8.2] - 2026-11-28

Security fixes for automatic replies from an internal review. Nothing here needs a setting changed to take effect. Rules with *sender contains* should be checked once: the condition is stricter now. Automatic replies that name the help desk's own website without `https://` are held back unless that domain is on *Allowed link domains*.

### Security

- **The send guard no longer lets links to other domains pass as allowed ones.** The host of a link was read up to the first `/`, so `https://evil.com?.allowed.com`, `https://evil.com#.allowed.com`, `https://evil.com\.allowed.com` and `https://evil.com%2f.allowed.com` counted as links to `allowed.com`, and `https://allowed.com"@evil.com` as well. The host now ends at the first `/`, `?`, `#` or `\`, after the user part, without the port; a link with `\` or `%` in that part, or with characters no host name has, fails.
- **Domains without `https://` are checked too.** `evil.com/login` or `kunden-portal.evil.de` in a reply passed the guard, and mail programs turn them into links. Now any word that looks like a domain counts as a link and must be on *Allowed link domains*. Email addresses are left to the address check; version numbers and file names (`1.2.3`, `invoice.pdf`) don't count.
- **The send guard checks what the AI agent read in other tickets and attachments.** It only knew the open ticket's own internal notes. Text returned by *read related ticket* and *read attachment* during an automatic run now counts like an internal note: eight words in a row copied into the reply hold it back (`copied_read`), unless the customer wrote them too, and the reviewer gets it as `<read_material>` (the newest 8,000 characters).
- **No automatic reply after content the send guard can't check.** When an automatic run read a PDF or an image with *read attachment*, or fetched a web page with `web_fetch`, its reply is not sent. It waits as a proposal in the ticket for a person to confirm (with *Allow sending replies* on, like any proposal that sends), the run's note says so, and the log names the reason (`unchecked_file`, `unchecked_fetch`). Other changes of the run still go through.
- **Automatic replies go to the ticket owner only.** They went to the owner and every collaborator, and the send guard counted the collaborators' addresses as known. The CC list of an email is chosen by its sender, so an attacker could add themselves and receive the replies. A proposal that a person confirms still goes to the owner and the collaborators, as listed in its preview.
- **An automatic run reads only linked tickets.** *Read related ticket* also opened every open ticket of the same customer (meant for choosing a lead ticket). In automatic runs it is now limited to the parent and the sub-tickets; the chat and proposals keep the wider choice.

### Changed

- **"Sender contains" is anchored.** A full address (`alerts@example.com`) matches only that address, `@example.com` only addresses ending in it, and a plain domain (`example.com`) that domain and its subdomains. Before, any part of the address matched, so `@example.com` also matched `x@example.com.evil.io`. The rule form now says that the sender of an email is not verified.
- **Automatic sub-tickets get a fixed subject**, "Sub-ticket of #…" ("Unter-Ticket zu #…"). The subject the AI agent planned is the first line of the sub-ticket's internal note, so model text no longer becomes the subject a customer sees in osTicket's mails.
- The send guard also recognises national phone numbers (`0221 123456`, `0171/1234567`), not only international ones.
- CI: all GitHub actions pinned to commit SHAs instead of tags; actionlint runs from the shared
  action in `github-config-security-workflow` with checksum check (security workflow v1.2.1).

### Known issues

Found in the same review, not fixed in this release:

- **`web_fetch` can't be switched off per rule.** Once *Pages the assistant may read* holds a domain, every AI agent gets the tool. Since this release a fetched page stops an automatic reply (above), but the AI agent still reads it.
- **Domain lists accept public suffixes** such as `co.uk` or `github.io` in *Allowed link domains* and *Pages the assistant may read*, which allow every site below them.

## [0.8.1] - 2026-11-26

### Fixed

- **AI agents no longer stop for the rest of the day after a busy morning, unnoticed.** They counted against the chat's limit of 500,000 tokens per agent and day. A triage run costs about 20,000 tokens (more since 0.8.0, which reads the whole thread), so a morning with 25 alert mails used it up; every run after that failed with `limit_tokens`, and the only trace was the fallback's comment in each ticket. AI agents now have their own limits, *AI agents: runs* (500) and *AI agents: tokens* (2,000,000); the chat limits stay as they were.
- The fallback's comment names a failed run's reason in words ("daily AI limit reached") instead of the error code.

### Added

- **Admin alert when AI agents stop working.** A run that fails for a reason that repeats on every ticket (daily limit, no or refused API key, no access to the ticket) mails the admin address through osTicket's admin alert and writes a warning to the system log, once per AI agent, reason and day.
- Status tab: **Daily limits** shows AI agents that reached a limit today.

## [0.8.0] - 2026-11-23

Security fixes from an internal review. Nothing here needs a setting changed to take effect, except the new rule option.

### Security

- **An automatic rule that creates sub-tickets no longer starts itself again on them.** A *new ticket* rule with the action *Sub-ticket* ran again on each sub-ticket it created, which created the next one: 15 chained tickets from one in three cron runs, unbounded with *Requests per day* set to 0, and reachable through text in a customer's message. Now a sub-ticket does not start *new ticket* rules, a sub-ticket gets no sub-tickets of its own (*ticket is a sub-ticket itself*), and an automatic run creates at most 3. The parent check reads the stored value, since a cron run that works on several jobs can hold an older copy of a ticket.
- **The send guard's reviewer now reads the internal notes.** The word check catches only eight words in a row copied from a note; a note reworded or translated into the reply got past it, and the reviewer never saw the notes. It now gets them as `<internal_notes>` (the newest 8,000 characters) and refuses a reply that passes on what only they say (`review_internal`). Internal notes written by AI agents count for both checks too, except a held-back draft and the list of changes under a run's own note.
- **A sub-ticket's text no longer stands in the thread as the customer's HTML.** osTicket writes a new ticket's first message in the customer's name, and the planned text was stored there as HTML. It could carry links or images, and the send guard took it for the customer's own words. The first message is now a fixed line; the text is an internal note of the AI agent, as plain text.

### Added

- Rule option **leave internal notes out of what the AI agent reads**: no internal notes in the thread, their attachments or a related ticket the AI agent reads. On for new rules, off for rules saved before, recommended for rules that may send replies ([RULES](docs/RULES.md)).

### Fixed

- **AI agents in rules saw only the latest customer message.** Before a run, the rule's conditions read the latest message through the thread's entry list, which then stayed cached as that one entry; the AI agent's context, the send guard's customer text and its internal notes read the same list. An automatic or proposed run now reads the whole thread again (up to *Thread length*), as the chat always did. Expect longer prompts per run.
- Notes the plugin writes (run notes, AI notes, held-back drafts, sub-ticket text, parent-ticket notes) were cut at the first `<` that looked like a tag: "if a<b then" ended after "if a". osTicket's clean-up balances HTML even in plain-text entries; the text is escaped first now.

## [0.7.1] - 2026-11-07

### Fixed

- **No mail for a new ticket the AI agent hung under a lead ticket but left open.** A new, related request (same sender, different matter) was linked as a sub-ticket, assigned, and stayed silent: the after-run alert treated every sub-ticket as settled. Now only closed tickets stay quiet; an open sub-ticket gets the assigned alert like any other. The weekly summary lists only closed ones.

## [0.7.0] - 2026-11-03

### Added

- **One mail per new ticket, after the AI agent.** An automatic run assigns without osTicket's alert; once its note is posted, the assignee (or the team's members) gets osTicket's own *assigned* alert, with the note as the template's `%{comments}`: the AI agent's assessment, next step and every change, and the ticket in its final state. Tickets the run closes or hangs under a lead ticket stay quiet. Meant for help desks that switch osTicket's *New ticket* alert off and stop assigning in ticket filters ([RULES](docs/RULES.md#one-mail-per-new-ticket-070)).
- **Assign when the AI didn't** (new setting, on by default): a new ticket still unassigned after *Wait (minutes)* (default 10) goes to the agent set under *Agent for these tickets and the summary* (empty: the department's manager), with osTicket's assignment alert saying why: no rule matched, run failed, limit, automatic work paused, a proposal waits, or the AI assigned nobody (then with its answer). Only tickets that arrive after the setting is first active, at most one day old, once per ticket.
- **Weekly summary** (new setting, off by default): weekday and hour in that agent's time zone; tickets AI agents closed or hung under a lead ticket without a mail, fallback assignments and failed runs of the last 7 days, each with a link.

### Fixed

- An assignment to whoever already has the ticket was logged as refused ("failed (rejected)" in the run's note): osTicket's assignment lists leave the current assignee out. It counts as unchanged now, like a status the ticket already has.
- *Pages the assistant may read* had no effect: the setting was saved but not handed to the assistant, so `web_fetch` stayed off.
- The note of an automatic run no longer triggers osTicket's *new internal note* alert; the assignment alert carries it.

## [0.6.0] - 2026-11-02

### Added

- Rule condition *Sender contains*: the email address of whoever wrote the latest customer message, the ticket's owner before there is one. Several entries separated by commas, any one matches; a whole address or a part such as `@example.com`. Like every condition it must match together with the others, so "text contains X from sender Y" fits in one rule, e.g. for system mails that should be filed without asking ([RULES](docs/RULES.md)).
- **Pages the assistant may read** (new setting, empty = off): with a Claude model, the assistant may open links from the ticket that point to the listed domains, such as a vendor's security advisory, through Anthropic's server-side `web_fetch` tool. The fetch runs at Anthropic, never from the help desk server; at most 3 pages per request and 8,000 tokens per page. Fetched pages count as ticket data, never as instructions. OpenAI and Mistral models keep working without it.

### Fixed

- The model saw no link targets: thread entries were read through osTicket's search text, which drops every `href`. Alert mails often name the affected site or the fix only in a link. Entries now keep their links as "text (URL)"; Microsoft 365 Safe Links wrappers are unwrapped to the real target, and links over 500 characters, `javascript:` and `data:` links are left out.

## [0.5.5] - 2026-11-02

### Security

- Saving an AI agent in osTicket's agent form (Admin → Agents) reset its authentication backend, which the form doesn't list, and could give it a known password. Both are now put back after every save of an AI agent's record; the rest of the form's changes stay. The other two locks (unknown password, session ended at once) held throughout.

## [0.5.4] - 2026-11-02

### Fixed

- With SMTP, mail failed after an AI agent was alerted: its `@example.com` address is refused by mail servers, and osTicket 1.18 then fails every further mail of the same run ("Cannot issue HELO to existing session"), alerts to people included. Each AI agent's address can now be set on the *AI agents* tab, with the checks of osTicket's agent form plus a refusal of the help desk's own addresses, which osTicket would fetch back. The *Status* tab warns while an AI agent has an address no mail server delivers to ([RULES](docs/RULES.md)).
- The form for a new AI agent offered disabled departments, which osTicket then refused.

## [0.5.3] - 2026-11-02

### Added

- Ticket action "Help topic" (`set_topic`): the topics the ticket view offers the agent. A topic with an SLA plan brings it along and the due date is recomputed. Undo puts topic and SLA back.
- Ticket action "Parent ticket" (`link_parent`): hangs the ticket under an open ticket of the same customer, for duplicates and alert series. A note about this ticket is posted on the parent first. No chains: a sub-ticket or a ticket with sub-tickets gets no candidates. Undo removes the link; the note stays.
- A waiting proposal of an AI agent shows as a dot on the chat bubble and on board cards (`GET /ai/marks`, only tickets the agent can open).
- Automatic runs of the last 24 hours show in the ticket's chat, with undo for any agent who can open the ticket (`POST /ai/autoundo`, own permissions apply).
- A picture per AI agent, on its proposal and run cards and at its thread entries.
- Settings chat: create departments, give agents access to a department with a role or take it away, filters that reject tickets or send an email to fixed addresses. Undo for each ([ADMIN](docs/ADMIN.md)).
- Other plugins' actions: the Ticket Board (0.6.0) adds "Release assignment" and "Mark as answered/unanswered".

### Changed

- One note per automatic run: the AI agent's own note followed by the list of changes; the rule's task is no longer repeated in it.
- osTicket's events of an automatic run (priority, status, …) name the AI agent instead of SYSTEM.
- A rule's task may be 3000 characters long (was 500).
- `read_related_ticket` also reads open tickets of the same customer, so the model can compare a possible parent ticket before planning `link_parent`.

### Fixed

- A rule job on a ticket that was closed in the meantime (e.g. by a ticket filter) is skipped without a model call, unless the rule asks for statuses itself. The log shows "skipped: ticket closed".
- Setting the status a ticket already has counts as unchanged instead of failed.
- The log shows refused changes with their label and what the model asked for, instead of an empty "set_status:".
- The help topic field asked osTicket for the signed-in agent, who doesn't exist in the cron.
- On the Ticket Board the chat window could overlap the quick view by a few pixels: it measured the drawer while it was still sliding in.

### Security

- Automatic runs never close a ticket with priority High or Emergency; that is left to a person. Proposals a person confirms are not affected.

## [0.5.2] - 2026-11-01

### Fixed

- The tabs of the admin page (AI agents, Rules, Log, Status) did nothing: they used osTicket's ul.tabs class, whose script takes over clicks for in-page panes.
- The log marked the lines of a proposal with ✕ as if they had failed; they now show • (waiting in the ticket chat). Times are in the agent's time zone.

## [0.5.1] - 2026-11-01

### Fixed

- Creating an AI agent failed with an HTTP 500 where a password policy plugin is active: the account got a random password, the policy rejected it and threw. AI agents now get the bcrypt hash of a random value written directly, past the policies (the unknown backend and the session check still block any login); errors while creating show as a message.

### Added

- "AI Actions" under Applications in the agent panel, linking to the page with AI agents, rules, log and status. Non-admins see a short note instead of the forms.

## [0.5.0] - 2026-11-01

### Added

- Settings chat for admins on admin pages: canned responses, help topics, list items, SLA plans, ticket filters and teams (create, change, disable), departments (change), team members (add, remove). Preview with before → after, Run, undo in the chat and for 24 hours in the log; nothing is ever deleted. Every change goes to osTicket's system log ([ADMIN](docs/ADMIN.md)).

### Changed

- Departments and teams are changed field by field instead of through core's form save, which rebuilds memberships from `members[]`.

## [0.4.0] - 2026-11-01

### Added

- AI agents: osTicket agent accounts the AI works as, assignable like anyone, with their own role, model and persona. Nobody can sign in with them (unknown backend, unknown random password, session ended at once).
- Rules: trigger (new ticket, assignment to the AI agent, new customer message, schedule), conditions, task, allowed actions and mode (proposal or automatic), with a flow view. Triggers queue jobs; osTicket's cron runs them.
- Proposals in the ticket chat, run with the rights of the agent who confirms.
- Automatic runs with the AI agent's role, an internal note each, a log and 24-hour undo.
- Send guard for automatic replies: fixed checks (links, addresses, secrets, copied internal notes, length), rate and loop limits, a reviewer model, fail closed; held replies become an internal note.
- AI notice in automatic replies (EU AI Act Art. 50(1)), on by default, text configurable.
- Admin page `scp/ajax.php/ai/admin` with AI agents, rules, log and cron status. Emergency stop in the settings.

### Fixed

- Collaborators in the reply preview: osTicket returns a query set, which was cast to an array.

## [0.3.0] - 2026-11-01

### Added

- OpenAI (GPT-6.1 Sol, GPT-6.1 Terra, Responses API with `store: false`) and Mistral (Large, Medium, EU) next to Claude. The model setting picks the provider; the key source works the same, with `OPENAI_API_KEY` and `MISTRAL_API_KEY` as environment variables and a key format check per provider.
- Sending a reply to the customer: preview with the full text and the recipients (owner and active collaborators, as the reply form), sent only after Run, not undoable. Setting "Allow sending replies", off by default.
- Read tools the model uses during its turn: the parent ticket or a sub-ticket the agent may open, and attachments of the ticket (text files as text; PDFs and images with Claude models). Attachments are listed in the ticket facts.
- Extension point for other plugins: the signal `ai-actions.tools` adds actions that go through the same preview, Run and note (docs/EXTENSIONS.md).

### Changed

- Default model is Claude Sonnet 5.5.

## [0.2.0] - 2026-11-01

### Added

- Earlier conversations: "New" and 12 hours idle no longer delete a conversation, they move it to an archive. The clock icon lists them per ticket, newest first, read only, for the own agent only. Kept for a configurable number of days (default 90, 0 = not kept).
- The model sees the parent ticket and the sub-tickets (number, subject, status, assignee, due date), only those the agent may open.
- Settings for the assistant's name, icon (five icons, first letter, or own image), accent colour and welcome text.
- Large view, a window resizable by its top-left corner (remembered per browser), full screen on phones.
- Three suggestions in an empty conversation.
- The SLA due date in the ticket facts while no own due date is set, so the model and the ticket view agree.
- The model and the error messages call the system by the help desk name from Settings → System instead of "osTicket".

### Changed

- Undo shows no countdown; after 30 seconds the button stays, greyed out.
- After a run or an undo on the Ticket Board, the page reloads with the quick view of the ticket open again, so the drawer shows the new values.
- Thread entries and the due date reach the model in the agent's time zone instead of database time.

### Fixed

- A due date was stored as UTC: "17:00" showed as 18:00 in Berlin in winter. The plugin now passes the time with the agent's offset for that date, so summer and winter time are right.
- The Plesk path hint in the settings lost its `<domain>` placeholder.

## [0.1.0] - 2026-11-01

First release.

### Added

- Chat bubble in the bottom-right corner of the agent panel. The conversation belongs to the open ticket: the ticket view or a card in the Ticket Board's quick view. The window moves aside while the board's drawer is open.
- Conversations per agent and ticket, kept on the server only (12 hours idle, 20 messages, "New" starts over). The browser sends only the next message.
- The model learns in its next turn whether a plan ran, was discarded, expired or was replaced by a new message, and sees new thread entries.
- A plan is turned into a preview card in the chat and runs only after the agent confirms.
- Due date as the first action, through the same core path and permission check as osTicket's own field dialog.
- Plans are stored server-side, bound to agent and ticket, valid for 10 minutes and runnable once. The browser only sends the plan ID.
- Internal note "AI action" on every run with the request and the result of each change.
- Access by primary role; off by default.
- Offline stand-in for the model (`SPA_AI_FAKE=1`) for the local test stack and CI.
- Claude API over plain HTTPS (API version 2026-10-21), no SDK and no third-party packages. Server-side fallback on refusals, one retry on 429/5xx.
- API key from one source the admin chooses: a file outside the osTicket directory (default), `ANTHROPIC_API_KEY`, or stored in the plugin settings, encrypted by osTicket with `SECRET_SALT` and never shown again. Never in clear text in the database, never logged.
- The model reads the ticket's facts and thread (newest first, bounded) as a block marked untrusted; only the agent's request counts as instruction.
- Settings for model (Opus 5.5 / Sonnet 5.5) and effort.
- Status, priority, assignment to an agent or team, and transfer, each through the core dialog's path and permission check. The model picks values only from the lists osTicket shows this agent; they are checked again when the plan runs.
- Changes run in a fixed order (fields, assignment, transfer, status last). Closing after an assignment in the same plan keeps the new assignee instead of core's "closing agent becomes assignee".
- Setting a value the ticket already has counts as done, not as an error.
- Internal notes, reply drafts and sub-tickets. The preview shows their full text. A draft goes into the agent's own reply field (never sent, an existing draft is kept) and needs the reply permission; a sub-ticket gets the parent's customer, department and help topic (or the default topic) and is linked by `ticket_pid`, and needs the create permission. These three are not undoable.
- Prompt hardening: block tags the prompt is built from (`ticket_data`, `agent_request`, `plan_result`, `ticket_options`) are neutralised in ticket text and option labels. JSON responses send `nosniff`. The per-agent lock is unique per osTicket install on a shared database server.
- Limits per agent and day: messages (default 100) and tokens (default 500,000), 0 for none. A message is counted before the model is called; tokens are added from the API's usage. One message at a time per agent (MySQL named lock). The thread length the AI reads is a setting (2,000 to 50,000 characters).
- Undo for 30 seconds after a run: puts every changed field back in reverse order (status first, transfer back before the rest), with the same permission checks, plus an internal note "AI action undone". The old values stay on the server; the model learns about the undo in its next turn.
- Colours are themeable custom properties (see the head of `assets/ai-actions.css`).
- The key file may start with a BOM and end with CRLF (panel file managers save it that way). A key file outside `open_basedir` is reported as such instead of "unreadable"; the install guide shows the Plesk `private` folder.

[Unreleased]: https://github.com/studio-prisma/osticket-plugin-ai-actions/compare/v0.8.5...HEAD
[0.8.5]: https://github.com/studio-prisma/osticket-plugin-ai-actions/compare/v0.8.4...v0.8.5
[0.8.4]: https://github.com/studio-prisma/osticket-plugin-ai-actions/compare/v0.8.3...v0.8.4
[0.8.3]: https://github.com/studio-prisma/osticket-plugin-ai-actions/compare/v0.8.2...v0.8.3
[0.8.2]: https://github.com/studio-prisma/osticket-plugin-ai-actions/compare/v0.8.1...v0.8.2
[0.8.1]: https://github.com/studio-prisma/osticket-plugin-ai-actions/compare/v0.8.0...v0.8.1
[0.8.0]: https://github.com/studio-prisma/osticket-plugin-ai-actions/compare/v0.7.1...v0.8.0
[0.7.1]: https://github.com/studio-prisma/osticket-plugin-ai-actions/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/studio-prisma/osticket-plugin-ai-actions/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/studio-prisma/osticket-plugin-ai-actions/compare/v0.5.5...v0.6.0
[0.5.5]: https://github.com/studio-prisma/osticket-plugin-ai-actions/compare/v0.5.4...v0.5.5
[0.5.4]: https://github.com/studio-prisma/osticket-plugin-ai-actions/compare/v0.5.3...v0.5.4
[0.5.3]: https://github.com/studio-prisma/osticket-plugin-ai-actions/compare/v0.5.2...v0.5.3
[0.5.2]: https://github.com/studio-prisma/osticket-plugin-ai-actions/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/studio-prisma/osticket-plugin-ai-actions/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/studio-prisma/osticket-plugin-ai-actions/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/studio-prisma/osticket-plugin-ai-actions/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/studio-prisma/osticket-plugin-ai-actions/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/studio-prisma/osticket-plugin-ai-actions/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/studio-prisma/osticket-plugin-ai-actions/releases/tag/v0.1.0
