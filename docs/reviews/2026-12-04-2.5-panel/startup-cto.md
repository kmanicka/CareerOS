# Startup CTO (Dana Kowalski): review of CareerOS 2.2.0 (2.5 branch)

## Verdict
I'd recommend it to my engineers who get laid off, with caveats, and I'd still read their resumes the same way. 2.5 helps the candidate run a search; it does little for what I screen on. The best resume line the app produces is still the sample's "Led the ledger service rewrite, 40,000 requests a second", which has a number but not ownership. I'd call that candidate only if the interview could show they were paged for it. Blind spot: I favor startup pace, so I may undervalue the big-tech laid-off persona this is built around.

## What works
- Offers with level and total comp (docs/specs/offers.md): "Levels differ between companies, so CareerOS never compares them", and year-by-year sums from the person's own figures only. Refreshers are kept out of the sums and RSUs on a "words" schedule are left out too. That is how a candidate should read an offer, and it is what I'd want them to bring to me.
- "Nothing is saved until you accept it" for inbox items (docs/specs/inbox.md). Postings carry the posting's own words and a link, so a candidate can't act on a hallucinated job.
- Offer coach rule: "accepting an offer as it is is always a good choice". My offers are not padded for negotiation, and I'd welcome candidates who negotiate on method, not a reflex.
- Next steps are tied to real records ("a step that names a record the person doesn't have is dropped", PRD 5.1), so they stay concrete.
- "Part of this was left out. See why." on dropped sentences. This is the first place the "never invents a fact" promise is visible to me. I'd want to see it on the resume too.

## Findings
| # | Severity | Area | Finding | Evidence | Recommendation |
|---|---|---|---|---|---|
| 1 | Major | Resume signal | The sample, which sets the standard, reads "Led the ledger service rewrite, 40,000 requests a second". "Led" is the word I discount, and there is no team size, no before/after, no on-call. The app's own sample teaches candidates the weak shape. | app/src/features/sample/samplePeople.ts (se_ledger) | When a fact has a verb like "led" or "drove" and no ownership detail, ask one question: "What did you personally build and what broke?" Then show the better sample line. |
| 2 | Major | Learn / Skill coach | Learning topics are ranked by how many saved jobs ask for them. Hours logged can become a proposed fact, but the PRD doesn't say what makes an outcome count. A "passed a certification" fact on a resume is nearly worthless to me; shipped work is the evidence. | docs/prd/v2.5.md 8.2, 8.3 | Make shipped, linkable things (repo, write-up, deployed project) outrank certificates in proposed facts and in the topic ranking. |
| 3 | Major | Network | Referral nudges ("Ask for a referral", Draft button) are good, but the drafts are for my inbox. I get a lot of cold asks. Nothing in the 2.5 PRD tells a candidate that a referral for a small company needs a specific, checkable ask. | docs/prd/v2.5.md 7.5 | Add one line to the referral draft: name one thing you built that matches the posting, with a number. Keep one ask per contact (already in the rules). |
| 4 | Major | Fit read / audience | US tech is aimed at big-tech layoffs and new grads. There is no sample or guidance for a candidate going to a 60-person company, where the same 8 years reads differently (scope, ambiguity, no staff ladder). | samplePeople.ts: Jordan Lee targets Stripe "Staff"; fit item "5 or more years at staff level" | Add a startup posting to the samples, and a fit note: "levels don't map to small companies; say what you owned." My bias: I'd weight this higher than a big-company reader would. |
| 5 | Minor | Trust / verification | I can't verify a "confirmed" fact. The confirmation is the candidate's own say-so. The marks make me trust the candidate's process, not the claim. | docs/prd/v2.5.md 1, 10.1 | Don't change the promise. Let the resume carry, per line, a link when the fact came with one (repo, write-up). A link I can click beats a mark. |
| 6 | Minor | Briefings | A weekly briefing from a coach that says "You saved 3 jobs, moved Datadog to Interviewing" is activity, not progress. It could encourage volume. | docs/specs/inbox.md, "Since last time" | Fine as built (code-written, counts only). Make sure no streak or volume pressure shows up in any copy. |
| 7 | Minor | Honesty on host chat | `private` is protected only by skill instructions, not code, and the PRD says so plainly. Deal-breakers and notice period are exactly the facts I'd hate to see leaked. | docs/prd/v2.5.md 10.3 | Keep saying it plainly in the UI where the person turns on a schedule, not only in PRIVACY.md. |
| 8 | Idea | Mock interview | The mock interview is now a tool Claude calls. For a startup loop I'd want it to start with "tell me something you built" and push on what broke, so candidates practice owning the answer. | PRD 5.1; Interview coach charter | Add that opener to the Interview coach charter, not the code. |

## Missing for someone like me
1. A resume line shape that shows ownership and consequence (built, shipped, paged, what changed). Nothing in 2.5 changes resume output.
2. Guidance for a candidate choosing between big company and startup: what to ask, what to expect. Comp and levels template exists; there is no equivalent for scope.
3. A way to attach evidence (repo, write-up) to a resume line, since I can't verify the marks.
4. "I don't know" handling: I respect candidates who say it. The app doesn't coach that.

## Questions for the owner
1. Is the target candidate big-tech laid off only, or also people heading to startups? The samples and fit read answer only the first.
2. Will a proposed fact from the learning log ever outrank a shipped project on the resume?
3. Do you want the resume to show a link beside facts that came with one?

## How I reviewed
Read docs/reviews/PROTOCOL.md, docs/prd/v2.5.md sections 1 to 12, docs/specs/offers.md, docs/specs/inbox.md, app/src/features/sample/samplePeople.ts, and the 2.5 design boards (us-tech, inbox, agent-turn PNGs; they were too small to read at full-page scale, so I relied on the specs). I did not run the app. App version in app/package.json is 2.2.0. I did not review resume export code or the tailored-resume prompt in depth (2.5 doesn't change them). Everything about Claude's behavior in the host chat and scheduled tasks was judged on paper; the spikes' live checks are the owner's.
