# AI agents and rules

From 0.4.0 the assistant can also work on its own: as an **AI agent**, following **rules**. Everything lives on the plugin's admin page, `scp/ajax.php/ai/admin` (admins only; the link is also in the plugin settings).

## Before you start

- **osTicket's cron must run.** Rules only queue work; the cron does it. Schedule `api/cron.php` every 1–5 minutes (Plesk: Websites & Domains → Scheduled Tasks). The *Status* tab shows when it last ran. osTicket's "auto-cron" while agents browse helps, but isn't enough on its own.
- **Emergency stop:** plugin settings → "Pause all automatic work". Nothing runs or is sent automatically while it is on; queued jobs wait. The chat keeps working.

## AI agents

*AI agents* tab → name, department, role, optionally a model and a short persona.

- An AI agent is a normal osTicket agent: it appears in assignment lists and its role decides what it may do. Give it a role with only what it needs.
- Nobody can sign in with it: it gets an authentication backend that doesn't exist, a random password nobody knows, and any session of it ends at once. Editing it under Admin → Agents is fine: the plugin puts backend and password back after each save there.
- **Email address.** osTicket alerts an AI agent like any agent (new ticket in its department, assignment, …), and every agent needs an address. Without one given, it gets `…@example.com`. That is fine without SMTP. With SMTP the mail server refuses that domain, and osTicket 1.18 then fails every further mail of the same run, alerts to people included (system log: "Cannot issue HELO to existing session"). So with SMTP, set an address in the *Email (alerts)* column that your mail server accepts:
  - a team mailbox osTicket doesn't fetch, or an empty distribution list if nobody needs the alerts;
  - for several AI agents on one mailbox, plus addresses (`team+triage@…`), if your mail server supports them; osTicket wants a different address per agent.
  - Not one of the help desk's own addresses (Emails): osTicket would fetch its own alerts back and file mail from that address under the AI agent. The plugin refuses those, like osTicket's agent form does.
  
  The AI agent doesn't read mailboxes; its replies to customers go out from the department's address like anyone's. The *Status* tab warns while an AI agent has an address no mail server delivers to.
- Pause an AI agent on the same tab; its rules stop with it.
- A picture (https:// address or a path on this server) shows on its cards in the ticket chat and at its thread entries.

## Rules

*Rules* tab. A rule is a fixed chain, shown as five boxes:

**Trigger → Conditions → AI agent + task → Allowed actions → Mode**

| Part | Choices |
|---|---|
| Trigger | new ticket · assigned to the AI agent · new customer message · schedule (every N minutes over open, overdue or stale tickets, at most 20 per run) |
| Conditions | departments, help topics, priorities, statuses, sources, text contains (subject or latest customer message, any of several words), sender contains (address of whoever wrote the latest customer message, any of several: a full address like `noreply@example.com` matches only that address, `@example.com` only addresses ending in it, `example.com` that domain and its subdomains; since 0.8.2, before it was any part of the address). The sender of an email is not verified and can be forged: use it to narrow a rule, never as the reason to trust a message; empty = all, filled ones must all match |
| Task | what the AI agent should do, in plain words, up to 3000 characters. The model treats it as the request; ticket content stays data |
| Allowed actions | note, priority, assignment, department, due date, help topic, parent ticket, status, sub-ticket, reply draft, send reply. The AI agent gets only these tools |
| Internal notes | "leave internal notes out of what the AI agent reads": the AI agent then sees no internal notes, neither in the thread nor as attachments, also not on a parent or sub-ticket it reads. On for new rules, off for rules saved before 0.8.0. Recommended for rules that may send replies (0.8.0) |
| Mode | **Proposal**: the plan waits in the ticket's chat window, the bubble and the board card show a dot; whoever opens the ticket runs it with their own rights or discards it. **Automatic**: it runs right away with the AI agent's role |

Rules run in the order given; "no further rules after this one" stops the chain. "Runs per ticket and day" caps a rule on one ticket.

A ticket that is closed by the time the cron gets to it (for example by one of osTicket's ticket filters) is skipped without asking the model, unless the rule lists statuses among its conditions.

### Follow-up and series (0.5.3)

- **Help topic:** the AI agent can set the help topic. If the topic has an SLA plan, the ticket gets it and its due date follows from it, instead of a date the model picks.
- **Parent ticket:** for duplicates and alert series, the AI agent can hang a ticket under an open ticket of the same customer. It first posts a note on that parent about what this ticket reports, so closing the child later loses nothing.
- **Follow-up date:** a status such as "Follow-up" plus a due date as the date to look again; both are existing actions, the task says when to use them.
- **Never closed automatically:** tickets with priority High or Emergency, whatever the task says.

### Sub-tickets (0.8.0)

- **One level.** A sub-ticket gets no sub-tickets of its own, in the chat as in rules ("ticket is a sub-ticket itself").
- **No chain.** A sub-ticket does not start *new ticket* rules, whether the plugin or another one created it with a parent. Later triggers (customer message, assignment, schedule) apply as usual.
- **At most 3 per automatic run.** Further ones are refused and listed in the run's note.
- **Text as an internal note.** osTicket writes a new ticket's first message in the customer's name. That message is a fixed line ("Sub-ticket of #… created by …"); what the AI agent wrote goes into an internal note of the AI agent, as plain text.
- **Fixed subject in automatic runs.** An automatic sub-ticket is called "Sub-ticket of #…" ("Unter-Ticket zu #…" for a German AI agent); the subject the AI agent planned is the first line of the note. A confirmed proposal keeps the planned subject, which the agent saw in the preview (0.8.2).

### What an automatic run may read (0.8.2)

An automatic AI agent reads the parent ticket and the sub-tickets of its ticket, and its attachments. Other open tickets of the same customer (possible lead tickets) can only be read in the chat and in proposals, where a person confirms. Everything an automatic run read goes to the send guard (below).

## One mail per new ticket (0.7.0)

osTicket alerts at once when a ticket arrives, before any AI agent has looked at it: *New ticket*, and *assigned* if a ticket filter assigns. With an automatic triage rule, set it up so the only mail comes after the run:

1. Admin → Settings → Alerts and Notices: switch **New Ticket Alert** off. Keep **Ticket Assignment Alert** on: agents still get it when someone assigns by hand.
2. Admin → Filters: remove *Assign to* from filters that match new tickets. Let the rule's AI agent assign instead (allowed action *Assign to agent* or *Assign to team*).
3. Admin → Emails → Templates → *Ticket Assignment Alert*: put `%{comments}` near the top. In an automatic run it holds the AI agent's note: assessment, next step, changes.
4. AI Actions settings → *Mail about new tickets*: choose the agent for unassigned tickets. Keep *Assign when the AI didn't* on, so a ticket no rule handled, or a failed run, still reaches someone.

What happens then:

| The run … | Mail |
|---|---|
| assigns an agent | one assignment alert to the agent, with the note |
| assigns a team | the alert to the team's members (or its lead), per osTicket's settings |
| closes the ticket (also when it hangs it under a lead ticket) | none; it shows in the log and the weekly summary |
| hangs it under a lead ticket and leaves it open | the assignment alert as above: a related new request still needs someone (0.7.1) |
| sets a due date and assigns nobody | none for now; at the due date the fallback assigns with "Time to check" and what the AI said (0.8.3; High and Emergency don't wait) |
| doesn't assign, fails, or doesn't run | after the wait, the fallback assigns with osTicket's alert and the reason |

## Ticket filters first

Messages that never need a decision, like "update finished", don't need a model call. Let a ticket filter (Admin → Manage → Filters) set a closed status: rules without a status condition skip tickets that are closed when the run starts, with 0 tokens, and the log says so. Up to 0.8.2 this failed when the mail was fetched and the rule ran in the same cron run.

Nobody looks at what such a filter closes, so make it narrow: match all rules, the sender, the exact subject, and a phrase from the text that only the success message has. Some tools send failures with the same subject.

## Automatic replies and the send guard

A reply an AI agent sends on its own goes out only if every check passes. Otherwise it is held back: an internal note "AI reply held back" with the draft and the reasons, nothing sent.

Content the checks can't read word by word stops automatic sending before any check (0.8.2): if the run read a PDF or an image with *read attachment*, or fetched a web page with `web_fetch`, the reply waits as a proposal in the ticket's chat window (the log says `unchecked_file` or `unchecked_fetch`). Confirming it needs *Allow sending replies*, like any proposal that sends; it then goes to the owner and the collaborators shown in the preview.

1. **Fixed checks:** only to the ticket owner, never to collaborators: the sender and the CC list of an email are whatever the sender wrote (0.8.2; a proposal a person confirms still goes to the owner and the collaborators, and its preview lists them); links only to the domains in "Allowed link domains" (empty = no links), with or without `https://` (`example.com/login` counts as a link; version numbers and file names like `invoice.pdf` don't), and a link whose host can't be read cleanly (`\`, `%`, `user@host` pointing elsewhere) fails; no addresses, IBANs, keys, passwords or phone numbers, international or national (`0221 123456`), the customer didn't write; addresses the reply may name are the owner's and the help desk's; no passage copied from an internal note (eight words in a row; an AI agent's notes count too, except held-back drafts and the run's own list of changes), nor from a related ticket or text attachment the AI agent read in this run, unless the customer wrote it too (0.8.2); at most 5,000 characters.
2. **Limits:** per ticket at most 1 automatic reply a day and 3 in total; for the help desk at most "Automatic replies per hour"; never to bounces, mailing lists, no-reply senders or auto-replies.
3. **Reviewer:** a second model call without tools sees the customer's messages, the reply, the task, the ticket's internal notes (the newest 8,000 characters) and the text of what the AI agent read from related tickets and attachments in this run (the newest 8,000 characters, since 0.8.2; PDFs and images only by name), and answers ok or not ok with reasons (data leak, internal notes passed on, also reworded or translated, injection, commitments, tone, invented facts, off task). Anything unclear counts as not ok. The internal notes go to the model provider for this call even when the rule keeps them from the AI agent (0.8.0).
4. **AI notice:** "This reply was written by our AI assistant." is added, as the EU AI Act (Art. 50(1), in force since 2 Aug 2026) requires. Text and switch in the settings; switch it off only if the AI is obvious otherwise, e.g. from the sender name.

## Log and undo

*Log* tab: every run with rule, AI agent, mode, result, send guard verdict and tokens. Automatic runs can be undone for 24 hours (sent replies can't), here and in the ticket's chat window, where any agent who can open the ticket sees the run and can undo it with their own permissions. Every automatic run leaves one internal note in the ticket: the AI agent's own note, if it wrote one, and the list of changes. osTicket's history of the ticket names the AI agent for these changes.
