# International grad (Li Wei, F-1/OPT): review of CareerOS 2.2.0 (branch feat/541-m21-panel, 2.5 work; package.json still says 2.2.0)

## Verdict
I would try it, but I would not rely on the new 2.5 parts yet. The old fit read knows about sponsorship, but the new parts (agent chat, "From Claude" job finding, scheduled briefings, Coaches, Network) never mention it. Jobs Claude finds for me could be ones that won't sponsor, and I would still apply to them out of fear. The PRD says "visa sponsorship stay first-class" (docs/prd/v2.5.md line 78), but I could not find that in the 2.5 code.

## What works
- The sponsorship read from v2.2 is kept. eligibility.ts `sponsorshipOf` reads the posting's own words ("Doesn't sponsor"), and chat/copy.ts:1291-1299 has "You said you will need them to sponsor you", "answer for the whole time you'd expect to be in the job", and "Ask early in the call whether they sponsor".
- The visa line is the same in every coach charter (career.ts:19, networking.ts:20, interview.ts:20, offer.ts:27, skill.ts:19) and in the skill (SKILL.md:43). No invented rules or fees, and it points me to my school's international office. That is honest and I believed it.
- The inbox is checked by code before it shows. inbox.md line 62 bans visa rules, deadlines and odds, and bans "counts of their things". Claude can't scare me with made-up numbers.
- The Skill's "A schedule exists only because the person asked" (SKILL.md:52) and "Take a break" help my anxiety. Also "if they sound low or distressed, don't push more applications" (SKILL.md:43).
- The sample "A new grad on OPT" (sample/copy.ts:36) is still there, so the first run speaks to me.

## Findings
| # | Severity | Area | Finding | Evidence | Recommendation |
|---|---|---|---|---|---|
| 1 | Major | Host chat job finding | "Find jobs that match my profile" is a main 2.5 feature. The `job` inbox item has company, role, link, location, posted, says, why. It has no sponsorship field. Nothing tells Claude to check whether the posting sponsors, or to use my "needs sponsorship" answer. | inbox.md:23; SKILL.md:~140 (coach mode); grep for sponsor in plugin/ finds only the visa-rule line | Add a rule to the skill: for a person who needs sponsorship, quote the posting's own sponsorship words in `says`, or write "the posting is silent". Do not guess from the company. Code then shows "Doesn't sponsor" using `sponsorshipOf`. |
| 2 | Major | Agent chat state | The per-turn state summary has no work authorisation or sponsorship. grep of ai/state.ts and ai/context.ts for sponsor/authoris finds nothing. The coach can't see I need sponsorship, so "next steps" and "which jobs to look at" ignore my main filter. | ai/state.ts, ai/context.ts | Put "needs sponsorship: yes/no/unsaid" in the state summary. Make a `shortlist` or `rolesFit` step weigh it, using the posting's words only. |
| 3 | Major | Skip advice vs. next steps | Skip this one is the thing I came for. The 2.5 next steps (`openJob`, `readFit`, `shortlist`) and briefings don't say how they connect to Skip. There is no "skip these jobs" in a briefing, so the Monday briefing may only add more to apply to. I will apply to everything unless something stops me. | inbox.md:30 action list has no `skipJob`; PRD goals 1-2 | Let a briefing say, for saved jobs that already have a Skip read, "you can let these go", with the reason. Keep it soft: "set aside, you can undo it". |
| 4 | Major | The 90-day clock | I came with a 90-day clock. Nothing in 2.5 keeps it. The PRD names a "severance clock" for laid-off people but not the OPT unemployment limit. Inbox says "dates, never a count of days" (inbox/copy.ts:159) and the skill bans counts. I understand why (no invented facts), but it means no briefing can say "you have X days left". | PRD line 77; inbox/copy.ts:159; inbox.md:62 | Let me enter my own OPT start date and unemployment-day count. Code does the counting, as a fact I confirmed, not Claude. Show it on Today and in the briefing. I'd also like a line "your school's international office (DSO) can check your count". Also the PRD says nothing about STEM extension timing. Do not give rules from memory, as already agreed. |
| 5 | Minor | Learn tab | Learn is about hours and projects, which is good for turning coursework into evidence, since a finished project can become a proposed fact (PRD line 291). But nothing helps me decide which of my two internships and class projects to put first for a data role. | PRD line 291; learn/ | Idea: from the proposed fact, show "used in these jobs' requirements" using only the posting's words. |
| 6 | Minor | Network | Contacts and "This week" help referrals, which are my best way past a company that doesn't sponsor. But no relationship type or hint says "ask about sponsorship". The skill's askEarly line exists only on the call prep card. | network/copy.ts (no sponsor hits); chat/copy.ts:1299 | In a draft to a recruiter or referrer, offer one optional line "Do you sponsor?", in my words. I send it. |
| 7 | Minor | Sensitive words | `SENSITIVE_WORDS` (chat/copy.ts:657) matches "opt". With Claude writing every reply, the line says what I type is sent to Claude. The words match my situation, so I feel watched, and I would have liked to hear that this stays in my account. | chat/copy.ts:654-660 | Say once, in plain words, where visa information goes and that Claude may use it for the job read. Check "opt" doesn't trigger for the verb ("opt in") (assumption: it may). |
| 8 | Minor | Version | package.json says 2.2.0 while the panel reviews 2.5. | app/package.json:3 | Fine if the release issue #542 bumps it. Say so. |

## Missing for someone like me
1. A way to focus the weekly list on sponsoring employers (the posting's words, not a list from Claude's memory).
2. My OPT / 90-day clock as a code-counted, confirmed date on Today and in briefings.
3. A "set aside these, they won't work for you" step in briefings that feels kind, not like a door closing.
4. Coursework and projects ordered for a specific job, with my words.
5. A one-line explanation of how US hiring works for an international grad (e.g. why asking about sponsorship early is normal). This is general information, with "ask your school's international office" for rules.

## Questions for the owner
1. Is the sponsorship answer meant to be part of the agent state summary and the host-chat skill in 2.5? The PRD says first-class.
2. Do you want a person-entered OPT clock, counted by code, or is it out of scope because of the no-visa-rules line?
3. Should a briefing ever recommend skipping, or only the fit read?

## How I reviewed
On paper only. I read docs/reviews/PROTOCOL.md, docs/prd/v2.5.md (sections 3, 4, 5, 9, 10), the coach charters, plugin skill and inbox.md, inbox/network/coaches copy, eligibility.ts and chat/copy.ts via grep, and the open issues (#504-#543). I did not run the app or open the design boards, and I did not read the screenshots. My statements that something is "missing" come from grep for sponsor/visa/OPT/authoris in the 2.5 feature folders (coaches, network, learn, inbox, plugin), so a mention in a file I did not open would change them. I did not read my-trial/.
