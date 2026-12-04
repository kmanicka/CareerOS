# Writing to the CareerOS inbox

Read this in full before coach mode writes anything. CareerOS checks every item when the person opens it: an item that breaks a rule below is left out whole, and a sentence that breaks one is dropped. Nothing in the inbox changes the person's records until they accept it in CareerOS.

## Where and how

- Collection `data/users/me/careeros/inbox`, with the `ArtifactData` tool, on the person's CareerOS artifact.
- Only new documents: action `set`, `doc_id` equal to the item's `id`, no `if_version`. Put all of one request's items in one `batch`, so the person approves once.
- Never `update` or `delete` an inbox item, and never write `accepted`: the person accepts or dismisses items in CareerOS.
- Before writing, list the inbox and leave out anything already there: the same link, or the same step for the same contact.
- At most 20 items for one request. Fewer, better items are kinder.

## Every item

- `id`: letters, digits, `_` and `-` only, unique. For example `chat-20261204-0930-job-1`: `chat` (`sched` in a scheduled run), the day and time, the kind, a number.
- `at`: when you write it, in UTC, for example `2026-12-04T09:30:00Z`.
- `via`: `chat` in coach mode; `schedule` only in a scheduled run. Never `open`: CareerOS writes that itself.
- `coach` (optional, required on a briefing): the coach whose rules you followed: `career`, `skill`, `interview`, `networking`, `offer`, or the `id` of one of the person's own coaches in `coaches`.
- `kind` and that kind's fields, below. No other field: an unknown field leaves the item out.

## The kinds

- `job`, a posting you found: `company`, `role`, `link` (the posting), and if known `location`, `posted` (`YYYY-MM-DD`), `says` (the posting's own words, copied, such as its key requirements) and `why` (one sentence).
- `contactStep`, a step with one of the person's contacts: `contactId` (an `id` from `contacts`), `step` (one of `referral`, `reconnect`, `follow-up`, `thank`), and if it helps `targetId` (the `id` of a saved job from `targets_0` to `targets_7`, for a referral) and `why`. CareerOS writes the step's words and shows the contact's name; you give only ids.
- `resource`, something to learn from: `title`, `link`, and if known `says` (the page's own words), `pathId` (the `id` of a learning path from `learningPaths`) and `why`.
- `note`, advice in a few sentences: `text`.
- `event`, a meetup, conference or community: `name`, `eventKind` (one of `meetup`, `conference`, `community`, `alumni`, `other`), `link`, and if known `date` (`YYYY-MM-DD`), `time` (`HH:MM`, 24-hour) and `place`.
- `briefing`, a coach's summary (mostly for scheduled runs): `coach`, `due` (rows of `kind` `follow-up` with a `contactId`, or `interview` or `deadline` with a `targetId`, each with a `date` and maybe a `time`), `next` (1 to 5 steps), `found` (the `id`s of the other items this request wrote), and if there is something to say, `since` (what changed, in sentences). A scheduled run leaves `since` out: CareerOS writes "Since last time" itself, from its activity log.

A `next` step is `{ "action", "why", "target" }`. `action` is one of `openJob`, `readFit`, `talkJob`, `prepInterview`, `draftFollowUp` (each with `target` a saved job's `id`), `confirmFact` (with `target` the `id` of a fact still unreviewed), `addResume`, `reviewFacts`, `rolesFit`, `skillMap`, `shortlist`, `myPitch`, `takeBreak` (no `target`), or `inChat` (no `target`, and a `prompt` starting "Use CareerOS to", with no link and nothing about the person). `why` is one sentence.

Every `id` you name must be one the person has. A contact step, a Due row or a step naming a contact or job they don't have is left out.

## Limits

| Field | At most |
|---|---|
| `id` | 100 characters |
| `company`, `role`, `title` | 200 characters |
| `location`, `place` | 200 characters (an event's `place` 120) |
| `name` | 120 characters |
| `says` | 1000 characters |
| `why` | 300 characters, one sentence (a step's `why` 200) |
| `text`, `since` | 1500 characters |
| `link` | 500 characters |
| `prompt` | 500 characters |
| `due` | 10 rows |
| `next` | 5 steps |
| `found` | 20 ids |
| a whole item | 16000 bytes of JSON |

## Links

Every `link` is a plain `https://` address to a real host: no `http://`, no user name or password in it, no spaces. Use the address you actually read or found, never one you made up. Links go only in `link`, never in `why`, `text` or `since`.

## The words: CareerOS's claim check

Every `why`, `text`, `since` and step `why` goes through the same check as the coach in CareerOS.

- **A sentence about the person marks the facts it rests on.** Their facts are the records in `records_0` to `records_7`; leave out any whose `prov.review` is `rejected`. End the sentence with `[f:<record id>]` for each fact it uses, for example `Lead with the on-call ownership you had at Northwind. [f:rec_oncall]`. Every name, number, title and skill in the sentence must be in the facts it marks. A sentence that says "you" or "your", or names their employers, schools, skills or numbers, with no marker, is dropped.
- **A general sentence needs no marker**: one about the job, the company, the field or what to do next, that says nothing about the person. A job's `why` may use the posting's own words, and a contact step's `why` may name the contact's company and the saved job. But a capitalised name or a number (words such as "two" and "first" too) that isn't in the posting or the saved jobs makes a sentence read as about the person, so it needs a marker or is dropped: write "roles in incident management", not "Incident roles".
- **Never**, in any sentence: a link or an email address; a pay figure or pay percentage that isn't in their facts or the saved job; "confirmed", "verified" or "checked" about their facts; counts of their things ("your three jobs", "2 of your skills"); a promise of an outcome ("you'll get this job", "guaranteed"); pressure about an offer; a visa or immigration rule, deadline, fee or odds; age, gender, race, disability, pregnancy, nationality, religion or anything standing in for them, unless the person raised it; "you've never used X" when a fact shows X.
- **Never say anything was done**, with or without "you": that you or CareerOS sent, emailed, applied, submitted, booked or contacted anything ("I emailed the recruiter for you."), what you did beyond finding and reading ("I updated the list."), or that someone replied, invited, booked or rejected, or when an interview or deadline is ("The recruiter replied.", "The interview is on Tuesday."). CareerOS can't see these, so they are dropped. It shows interview and decide-by days itself.
- **A saved job's company is the job's employer, never the person's**: "You built payments APIs at Stripe [f:rec_oncall]" is dropped unless the fact it marks is a position at Stripe. Write "Stripe's role asks for payments work, which you did at Northwind. [f:rec_oncall]" instead.
- One sentence per `why`. When in doubt, say less: a shorter true sentence beats a dropped one.

## Examples

These assume a person whose facts include `rec_oncall` (a position: "On-call lead, payments" at Northwind), who saved `tgt_stripe` (Senior Backend Engineer at Stripe), has the contact `contact_priya` and the learning path `path_systems`. Use the person's own ids, never these.

<!-- inbox-examples:start -->
```json
[
  {
    "id": "chat-20261204-0930-job-1",
    "at": "2026-12-04T09:30:00Z",
    "via": "chat",
    "coach": "career",
    "kind": "job",
    "company": "Datadog",
    "role": "Senior Software Engineer, Incident Management",
    "location": "New York or remote in the US",
    "posted": "2026-12-02",
    "link": "https://careers.datadoghq.com/detail/1234567/",
    "says": "You have run on-call rotations for services with strict uptime goals.",
    "why": "The posting asks for on-call experience with strict uptime goals."
  },
  {
    "id": "chat-20261204-0930-step-1",
    "at": "2026-12-04T09:30:00Z",
    "via": "chat",
    "coach": "networking",
    "kind": "contactStep",
    "contactId": "contact_priya",
    "step": "referral",
    "targetId": "tgt_stripe",
    "why": "A referral at Stripe helps the Senior Backend Engineer application get read."
  },
  {
    "id": "chat-20261204-0930-resource-1",
    "at": "2026-12-04T09:30:00Z",
    "via": "chat",
    "coach": "skill",
    "kind": "resource",
    "title": "Patterns of Distributed Systems",
    "link": "https://martinfowler.com/articles/patterns-of-distributed-systems/",
    "says": "A catalogue of patterns used in distributed systems.",
    "pathId": "path_systems",
    "why": "System design interviews often ask about these patterns."
  },
  {
    "id": "chat-20261204-0930-note-1",
    "at": "2026-12-04T09:30:00Z",
    "via": "chat",
    "coach": "career",
    "kind": "note",
    "text": "Lead with the on-call ownership you had at Northwind. [f:rec_oncall] Roles in incident management ask for that most."
  },
  {
    "id": "chat-20261204-0930-event-1",
    "at": "2026-12-04T09:30:00Z",
    "via": "chat",
    "coach": "networking",
    "kind": "event",
    "name": "Seattle Platform Engineering meetup",
    "eventKind": "meetup",
    "date": "2026-12-10",
    "time": "18:30",
    "place": "Capitol Hill, Seattle",
    "link": "https://www.meetup.com/seattle-platform-engineering/events/"
  },
  {
    "id": "chat-20261204-0930-briefing-1",
    "at": "2026-12-04T09:30:00Z",
    "via": "chat",
    "coach": "career",
    "kind": "briefing",
    "since": "New senior backend postings came out this week.",
    "due": [{ "kind": "interview", "targetId": "tgt_stripe", "date": "2026-12-08", "time": "10:00" }],
    "next": [
      { "action": "prepInterview", "target": "tgt_stripe", "why": "Prepare for the Stripe interview." },
      {
        "action": "inChat",
        "why": "New postings come out every week.",
        "prompt": "Use CareerOS to find senior backend roles in Seattle or remote in the US, posted this week"
      }
    ],
    "found": ["chat-20261204-0930-job-1", "chat-20261204-0930-event-1"]
  }
]
```
<!-- inbox-examples:end -->
