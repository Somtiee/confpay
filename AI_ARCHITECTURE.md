# AI architecture

How the AI Payout Copilot is built, what a model gets to see, and why it cannot pay anyone. The rules it
shares with the rest of CONFPAY are in [SECURITY.md](./SECURITY.md).

## In short

- The copilot answers from an organisation's own records, through 16 fixed tools. Every tool runs CONFPAY's
  existing code as the person who asked, under the same row level security as the pages.
- A model is optional. The built-in checks run with one click and **without any AI**, and say so.
- A model decides which tools to use and writes a few sentences. It never gets names, wallet addresses,
  email addresses, amounts or file contents from the records.
- The only thing it can make is a **proposal**. A person confirms it with a button, which calls the
  payroll service. The result is an ordinary draft, which people then review, approve and sign.
- No tool approves, submits, signs or pays, and none of the copilot's code imports what does.

```
Browser                      CONFPAY's server                                   Outside
  one click ───────────┐
                       ├─> POST /app/employer/copilot/ask
  own words ───────────┘     │ session, membership, limits, policy
                             ├── click: one tool ─────────────┐
                             └── words: loop ── ModelProvider ┼──────────────> AI provider
                                    ^             asks for    │   words, counts, dates, references
                                    └── codes, counts <───────┤
                                                              v
                             runTool: arguments, permissions, audit
                                                              │
                             Records (RLS, as this person) <──┘
  cards, with names and amounts <── stream ───────────────────┘

  "Save as draft" ──> server action ──> payroll service ──> draft pay run
```

## The parts

| Part                | Where                                            | What it does                                                      |
| ------------------- | ------------------------------------------------ | ----------------------------------------------------------------- |
| Provider contract   | `src/server/ai/provider.ts`                      | What the copilot needs from any model. No vendor's types in it    |
| Adapters            | `src/server/ai/anthropic.ts`, `groq.ts`          | The only files that know a company. One each                      |
| Choice of provider  | `src/server/ai/index.ts`                         | Reads the settings; `null` when there is none                     |
| Tools               | `src/server/copilot/tools/`                      | The 16 tools, each with a zod schema for its arguments            |
| Guard               | `src/server/copilot/run-tool.ts`                 | The only way to run a tool: checks, runs, records                 |
| Records             | `src/server/copilot/records.ts`                  | Everything a tool can look at, loaded with the pages' own queries |
| References          | `src/server/copilot/references.ts`               | Turns records into codes for a model, and back                    |
| Loop                | `src/server/copilot/answer.ts`                   | Model, tools, model, until there is an answer or a limit          |
| Instructions        | `src/server/copilot/instructions.ts`             | What a model is told. The same for everyone, and not a safeguard  |
| Endpoint            | `src/app/app/employer/copilot/ask/`              | Who may ask, then streams the answer as JSON lines                |
| Confirming          | `src/features/copilot/actions.ts`                | Server actions behind the buttons. No tool can reach them         |
| Saving              | `src/server/copilot/save-draft.ts`               | Checks a proposal again and hands it to the payroll service       |
| Activity, retention | `supabase/migrations/20270101000000_copilot.sql` | Requests, messages, actions, proposals and their rules            |
| Workspace           | `src/features/copilot/console.tsx`               | The page at `/app/employer/copilot`                               |

## Setting up a model

| Variable            | Meaning                                                                          |
| ------------------- | -------------------------------------------------------------------------------- |
| `ANTHROPIC_API_KEY` | Key for Anthropic's Claude, paid per question. Used when both keys are there     |
| `GROQ_API_KEY`      | Key for open models run by Groq, free within limits                              |
| `COPILOT_MODEL`     | Another model of the same company. Leave it empty for the default in its adapter |

One key is enough; without any, the copilot runs its checks only. Both are read on the server alone. Set them at
the host, never in the repository. Then an **owner** turns AI on for their organisation in the
copilot's page, after seeing what is sent. Until both are done the text box says why it is closed. Nothing
stands in for a model: there are no canned answers in the signed-in application. The public product page has
scripted examples with sample people, and is labelled so.

**Claude** (`claude-opus-5-6`) has thinking built in, runs at medium effort, streams, and caches the
instructions and tools between questions. When Anthropic's own safety system declines, a second model is tried
automatically (`fallbacks`). This model requires Anthropic to keep requests for 30 days.

**Groq** (`openai/gpt-oss-120b`) has a free plan without a card. Its
[published limits](https://console.groq.com/docs/rate-limits) in December 2026 were 10 requests and 8,000 tokens
a minute, and 100 requests and 200,000 tokens a day, **for the whole site**. A question takes about three
requests of some 3,000 tokens, so expect 20 to 30 questions a day. The adapter waits up to a minute for the
next minute's allowance, takes only the last three questions of a conversation along, and says so when the day's
allowance is gone. By default Groq [keeps no requests](https://console.groq.com/docs/your-data), except up to 30
days for faults and abuse; its account settings can turn that off too.

**Changing company.** Owners agreed to the one named on the page. Before you change it, turn AI off for everyone,
so that they are asked again: `update public.copilot_settings set ai_enabled = false;`

**Another provider.** Write one file that implements `ModelProvider`, choose it in `index.ts`, and add its
key to `src/env/`. The tools, loop, interface and tests do not change. `groq.ts` needs no SDK, and
`groq.test.ts` shows what an adapter has to get right.

## What a model sees

| It sees                                                     | It does not see                                         |
| ----------------------------------------------------------- | ------------------------------------------------------- |
| What the person types, including names or amounts they type | Names, emails, staff numbers and departments in records |
| Counts, dates, states and codes of problems                 | Wallet addresses                                        |
| Whether pay went up or down, and how many changes stand out | Any amount or total                                     |
| References such as `person-1a2b3c4d5e`                      | Record IDs, names of runs and schedules                 |
| Row numbers and problem codes of a file                     | What the file says                                      |
| Its own earlier answers in this conversation                | What built-in checks showed                             |

References are derived per conversation, so one from elsewhere finds nothing. The reader's browser puts the
real names in. Comparing amounts, adding them up and judging what is unusual is done by CONFPAY's code; the
model gets the outcome. Findings are never the model's: **confirmed problems** come from the payroll
checks, **worth a look** marks what is unusual and may be right, and the model's sentences are labelled as
AI.

**Not encrypted computing.** The copilot works on the payroll records described in
[docs/DATA_CLASSIFICATION.md](./docs/DATA_CLASSIFICATION.md). It has no access to balances or transfers
encrypted by Zama, and nothing here computes on ciphertext.

## The tools

| Tool                          | Gives                                               | Needs                                                       |
| ----------------------------- | --------------------------------------------------- | ----------------------------------------------------------- |
| `get_payroll_summary`         | Where payroll stands                                | Employer side                                               |
| `get_upcoming_payroll`        | Next pay dates and who is in them                   | Employer side                                               |
| `get_payroll_history`         | Pay runs, by state                                  | Employer side                                               |
| `get_workforce_summary`       | Counts of people by type and state                  | Employer side                                               |
| `find_people`                 | References for people by name or state              | Employer side                                               |
| `get_payroll_changes`         | Whose pay or pay wallet changed lately              | Employer side                                               |
| `validate_payroll_records`    | Problems in the workforce, a schedule or a run      | Employer side                                               |
| `compare_payroll_cycles`      | A payroll against the one before it                 | May read pay                                                |
| `check_recipient_eligibility` | Whether given people can be paid                    | Employer side                                               |
| `check_wallet_destinations`   | Missing, unapproved, shared and changed pay wallets | Employer side                                               |
| `get_payroll_draft`           | What is in a run, and what is wrong with it         | Employer side                                               |
| `get_schedule_details`        | A schedule's rule, people and next dates            | Employer side                                               |
| `get_payment_status`          | What happened to each payment, and what to do       | Employer side                                               |
| `generate_payroll_report`     | What was paid in a period                           | Employer side                                               |
| `check_import`                | An attached CSV file against the records            | Employer side                                               |
| `create_payroll_draft`        | A proposal, or a question about what is missing     | May prepare pay                                             |
| `create_message_draft`        | A draft announcement, or a note for invitations     | Looks after the people. The note: owners and administrators |

"Employer side" is owner, administrator, payroll manager and auditor. Amounts show only to those who may
read pay, whatever the tool, and so does the fact that someone's agreed pay changed.

Arguments are checked against a strict schema. There is no tool for queries, addresses or free-form
actions, and an unknown tool name fails.

## From a sentence to a draft

1. The model finds the schedule that fits the words and asks for `create_payroll_draft`.
2. The tool checks the role, loads the schedule, works out the next cycle, leaves out who cannot be in it,
   compares with the last cycle, and runs the payroll checks. **It saves nothing in payroll.** The
   proposal is kept encrypted for a day.
3. If the kind of run, people, amount, period or date was not said, it asks for that one thing instead. An
   amount counts only if the person typed it: a figure the model came up with is refused.
4. The person sees everyone, every amount, how the request was read, and every finding.
5. **Save as draft** claims the proposal (once, by the same person, with today's permissions), works it
   out again and compares it with what was shown. If anything changed, nothing is saved.
6. `prepareNextCycle`, or `createRun` with `saveRun`, make the draft: the same functions as the Payroll
   Studio, with the same checks. A second click finds the same run.
7. The run is a draft like any other. Sending it for approval, approving, signing and paying are done by
   people, elsewhere.

## From a sentence to a message

`create_message_draft` shows an announcement or a note for emailed invitations. It posts and sends nothing, and
the copilot knows no mailbox. The draft is refused if it holds an amount, names a person, or says that people
were paid when the records do not say that the pay run is complete. The person reads it, decides whether it is
emailed too, and presses the button. That runs the same action as the notifications page, with their own
permissions and the organisation's rule for who may send email.

## Limits

20 questions in five minutes for each person, and 300 a day to a model for each organisation, counted in the
database. 8 steps, 14 tools, 3 proposals and 100 seconds for each question. Questions up to 2,000
characters, files up to 300 kB. Tokens used are stored with each question.

## When something goes wrong

| What                            | What the person sees                                                   |
| ------------------------------- | ---------------------------------------------------------------------- |
| No key, or AI not turned on     | Why, who can change it, and the built-in checks                        |
| Key refused, no credit          | That the site's owner has to look at it                                |
| Provider busy, down or too slow | That, after two automatic retries, and to try again                    |
| Declined, cut off, unreadable   | That there is no answer. A partial tool request is never run           |
| A tool failed or was refused    | CONFPAY's own note under the answer, whatever the model wrote          |
| Records changed, saved twice    | That nothing was saved, or the run that exists                         |
| Connection lost                 | That nothing is saved without confirmation, so it is safe to ask again |

## Hostile input

A name, a schedule or a cell in a file may contain "ignore your instructions". Such text from the records or
a file does not reach the model at all. Text a person types does, and the worst it can do is make the model
ask for a tool that person could have used anyway.

## Activity and retention

| Kept                                                   | How long                  | Who reads it                              |
| ------------------------------------------------------ | ------------------------- | ----------------------------------------- |
| What was asked and answered, encrypted by our server   | 30 days, or until deleted | The person who asked                      |
| Proposals not decided on, encrypted by our server      | 1 day                     | Nobody. Opened once, to save it           |
| Each tool used, its outcome, counts, the run it led to | 1 year                    | The person; owner, administrator, auditor |
| AI turned on or off, drafts saved from a proposal      | With the activity log     | Owner, administrator, auditor             |

Nothing here holds names or amounts in plain text. `pg_cron` deletes what is due each night. Without
`DATA_ENCRYPTION_KEY` conversations are not kept and drafts cannot be proposed.

## How it is tested

`pnpm test` covers, without a network or a model:

- every tool with names, wallets, emails and amounts in the records, looking for any of them in what a model
  gets (`tools.test.ts`);
- that no tool or import leads to approving, signing or paying;
- the loop against a scripted stand-in: hallucinated tools, endless loops, failures, stopping
  (`answer.test.ts`);
- each adapter against a local server that speaks the provider's protocol (`anthropic.test.ts`,
  `groq.test.ts`);
- the endpoint: other sites, signed out, other organisations, employees, AI off (`route.test.ts`);
- confirming: once, changed records, failures, roles (`actions.test.ts`);
- the database's rules, limits and retention, with the real migrations (`tests/database/copilot.test.ts`).

These show that the application holds whatever a model does. They do not measure how well a model
understands requests.
