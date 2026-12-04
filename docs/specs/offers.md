# Comparing offers (2.1)

Status: written for #358 with the owner's standing choice of the recommended options. The owner approves it on the PR that builds it.

PRD v2.1 sections 7 ("Comparing offers"), 9.5, 9.8, 10 and 13. CareerOS has no salary data (PRD 9.5).

## What an offer holds

`Offer` in `model/types.ts`: `id`, `company`, `role`, `targetId` (a saved job, optional), `items`, `createdAt`, `updatedAt`, `rev`. Each item is one figure the person typed:

- `kind`: `base`, `bonus` (a set amount), `target-bonus` (#476), `rsu` (#509), `equity`, `sign-on` or `other`.
- `label`: the person's own name for it (for `other`, required).
- `amount`: a number, as the person typed it. For equity, the grant as they typed it ("4,000 RSUs"), with no value.
- `currency`: a three-letter code. Since 2.5 (#509) always USD from the form; an offer saved before keeps its own. Not for equity grants given in shares.
- `period`: `year`, `month`, `hour` or `once`.
- `includes`: what it includes, in their words (optional).
- For equity: `vesting` ("4 years, monthly") and `cliff` ("1 year"), in their words; and (#476) `strike` ("USD 12.40") and `shareClass` ("Class B common"), in their words, at most 80 characters each.

An executive offer (#476, the 2.1 panel's senior executive) can also hold `severance`, `changeOfControl` and `retention` on the offer: short text in the person's own words, at most 400 characters each, all optional. They are optional fields in the same `offers` collection, so there is no migration step and the schema stays 3.

### Levels and total compensation (2.5, #509)

PRD v2.5 sections 1 and 4 (US tech only), and the us-tech design board (`docs/design/2.5/us-tech.html`, section 3). Amounts are in US dollars; the form has no currency field, and every figure it saves has `currency: 'USD'`. An offer saved before 2.5 keeps its currency and period: editing it shows them as they were, and nothing is converted.

- `level` on the offer: the level as the offer letter says it ("L4", "Senior II"), at most 40 characters, optional. Shown as typed. Levels differ between companies, so CareerOS never compares them, and the card says so.
- `refreshers` on the offer: refreshers in the person's words, at most 200 characters, optional. Shown as typed and never in a sum, since they aren't promised.
- A bonus is one of three: a set amount (`bonus`), a target as an amount (`target-bonus`), or a target as a percent of base (`target-bonus` with `percent`). Code turns the percent into dollars from the offer's base pay each time it compares; `amount` keeps the dollars worked out when it was saved. With no base pay, the card says there is none to work it out from.
- `rsu`, an RSU grant: `amount` is the grant's value as the letter gives it, in dollars; `schedule` is one of a fixed list (25% each year; 5, 15, 40, 40; 33, 33, 22, 12; each over 4 years) or `words`, with the person's words in `vesting`; `every` is how often it vests (every month, quarter, 6 months or year); `cliff` is in their words. A schedule in words is never split by year, so the grant stays out of the sums, and the card says so. The form shows the split by year as the person types.
- A sign-on is paid once, in year 1 only. `payback` is what is paid back if the person leaves, in their words, at most 200 characters.
- Equity in options or units (`equity`) is shown as typed and never valued, as before.

All of these are optional fields of the `offers` collection, so old offers read as before and the schema stays 3; the format 4 migration (#510) takes them as they are.

**The sums** (code, `compareOffers`), per currency, from the person's figures only:

- **Each of years 1 to 4, at target:** base for a year, a set bonus, the target bonus as if it pays in full, that year's RSU vest at the grant's value, and the sign-on in year 1. **Four years** adds them up.
- **Year 1 cash you're promised:** base, a set bonus and sign-on, as first-year cash was before. A target bonus and RSUs aren't in it.
- Never in a sum: refreshers, a grant on a schedule in words, equity in options or units, an hourly figure, and terms.

**The comparison** is a table: one column per offer (company, with the role under it), a caption, and row and column headers. Its box scrolls sideways on a narrow screen, and is focusable and named when it does. The rows are "Your figures" (level, base pay, bonus, RSU grant, vesting, refreshers, equity, sign-on, each "Other" figure by its name, and the terms), each only when some offer has it, with "Not in this offer" where an offer has none; then "Sums from your figures, at target" (years 1 to 4, four years, and year 1 cash you're promised). Under it: Edit and Remove for each offer, Add an offer, and the notes for what the sums leave out (at target is a target, not a promise; an RSU grant counts at the letter's value and CareerOS doesn't guess the share price; refreshers; levels; a schedule in words; equity; hourly; currencies; terms).

**The form** starts with four labelled groups, base pay, bonus, RSU grant and sign-on, each with a dollar sign drawn before its amount, plus company, role, level and a saved job. A group left empty isn't saved. "Add another figure" adds a figure whose kind the person picks (a bonus, an RSU grant, equity in options or units, a sign-on or "Other"). "Other terms (optional)" is a disclosure, open when the offer has a term. An amount that isn't a number is marked, with "Write the amount as a number, such as 235000." under it, after Save.

**The coach** sees the level, refreshers, the target bonus in dollars, each grant's vest by year, each year at target and the four years through `compareOffers`, and may repeat them: `ownFigures` lists each of them, the percent as typed ("10%") and the payback words, so the pay check keeps them. Any other figure, such as what a level pays elsewhere, fails the pay check.

Offers are stored in a new `offers` collection, started by schema 3 (`3-stories-offers`; no document changes), and are in backup, restore and Delete everything.

## `compareOffers` is code

`domain/offers.ts`. It never calls Claude, and it computes only plain sums from the person's own figures:

- **First-year cash** (since 2.5, "Year 1 cash you're promised"), per offer and per currency: base for a year (a monthly figure times 12), plus a yearly bonus, plus sign-on. A **target bonus** is not in it: it is a target, not a promise. Since 2.5 it is in the sums at target, and the card says: "“At target” counts a target bonus as if it pays in full. It’s a target, not a promise." An hourly figure is not summed (the hours aren't known); the card says "Hourly: not summed".
- **One-off cash** (sign-on) is shown again on its own line, "Of which one-off (sign-on)", so the first year isn't read as every year (the 2.1 panel).
- **Different currencies** are never converted. Each offer's sums are shown per currency, and the card says: "These are in different currencies, so CareerOS hasn't compared them."
- **Equity** is never valued. The card shows the grant, the vesting, the cliff, the strike price and the share class as typed.
- **Terms** (severance, change of control, retention) are shown as typed, never valued, summed or compared with a market. When any offer has a term, every offer gets a row for it, "Not in this offer" where it has none, so the offers line up; when no offer has it, there is no row. The card says: "Terms are shown as you typed them. CareerOS doesn’t put a value on them."
- Every figure is labelled "Your figure", and every sum "From your figures". No market figure or range, from memory or anywhere else.

The `compareOffers` tool (read) returns this comparison to Claude, so the coach can talk about the person's own figures, with the strike price, share class and terms as typed. A pay figure Claude writes is kept only if it is one of the person's own figures, in their words for a strike price or a term, or a sum code made from them; any other pay figure fails the claim check (`pay`).

## The cards

- **Add an offer:** a form, in the conversation or from the Offer comparison card (2.5: see "Levels and total compensation" above). Equity has labelled fields for the strike price and share class, and "Other terms (optional)" holds severance, change of control and retention, each a labelled field in the person's words. Save, Cancel.
- **Offer comparison:** the table above. **Edit** and **Remove** for each offer; Remove has Undo.
- The Career coach offers the card when the person says they have an offer, or asks to compare. In guided mode, "Compare my offers" opens it.

## Negotiation (2.2): the Offer coach

Status: written for #360. Approved by the owner's delegation, 2026-11-30, with the recommended option at each choice below.

PRD v2.1 sections 8.3, 9.5, 9.8 and 9.10. Negotiation help is a method, built on the person's own figures. CareerOS still has no salary data.

### The coach

- **Built from** `.claude/agents/careers/offer-coach.md` by `app/scripts/build-coaches.mjs`, into `app/src/features/coaches/offer.ts` (id `offer`, role "Offer coach"). Its voice is the persona's "What you care about" and "How you talk". Its blind spot (making every offer something to negotiate) is never copied; its first rule is against it: accepting an offer as it is is always a good choice, offered beside any counter.
- **Reached by hand-over** (`docs/specs/coaches.md`), or from the New conversation menu with its scope line "Your offers, questions to ask, a counter" and three starters: "What should I ask about my offer?", "Help me word a counter", "I’d like to accept my offer as it is". Recommended over a button on the comparison card: one way in, the same as the 2.1 coaches.
- **Tools:** `profileStatus`, `compareOffers`, `draftOfferReply`, `listFacts`, `listJobs`, `getJob`, `handOver`. In a job's conversation, `compareOffers` is offered after the type's own tools, so it never pushes a 2.0 tool out of the Career coach's 16. The Career coach keeps `compareOffers` in a topic conversation and never has `draftOfferReply`.
- **Its rules**, after its own blind-spot rule and before the shared ones: pay figures only from the person (their offers and their own words) and a posting's range, each said with where it came from; never a market figure, a range or a percentage to ask for from memory; never suggest telling an employer current or past pay, or use it as a starting point for an ask (asked whether to share it: their choice, and the rules differ by place); negotiating as a method (questions first, then at most one ask with a reason from a confirmed fact, then stop and decide; never ask again after a no); replies to the employer only through `draftOfferReply`; it is for the person's new offers, not for reviewing a severance deal from a job they are leaving (it says so and points to an employment lawyer and their benefits or HR contact); legal, tax, benefits and visa questions get general information and the kind of professional to ask (an employment lawyer, a tax adviser, their benefits or HR contact, an immigration lawyer); never discourage an ask because of a visa, a gap, age or tone; never a value on equity, a converted currency or a market comparison.
- **Its scope on the info panel** ends: "It’s for your new offers, not for reviewing a severance deal."

### Replies to an offer: `draftOfferReply`

A propose tool, code only. Input: an offer's id from `compareOffers`, and `accept`, `questions` or `counter`. It returns a Draft message card; an id the person has no offer for returns no card. Three new draft kinds hold it, with the offer's id (`offerId`, optional on every draft) and the offer's saved job if it has one. Recommended over one free-form "message to the employer": each kind has fixed words and its own rules.

- **Saying yes as it is** (`accept`): thanks for the offer of the role at the company, "I’m happy to accept it as it stands", and asks what is needed next. No facts. This is the easy way to accept: the coach offers it beside any counter, and it is a starter prompt.
- **Questions first** (`questions`): thanks, then questions code picks from what the offer leaves out: always the offer in writing with its benefits, the start date, and when they need an answer; how the equity vests when a grant has no vesting or cliff; what decides a target bonus when there is one. No figure, and no facts.
- **A counter** (`counter`): thanks, "Before I decide, I’d like to ask about one thing", then the person's own ask, typed on the card ("What you’d like to ask for"), in their words as they wrote it. The hint says: if you name a figure, use the offer's figures, what you need, or the posting's range, and "A reason from your work is enough." It never invites current or past pay. CareerOS never suggests a figure. Then one reason from the person's strongest achievement ("Something I’d bring to the role:"), and an easy way out for both sides: "If that isn’t possible, I understand, and I’m glad to talk it through."

All three follow the draft rules (PRD 9.10): every word is a fixed template filled by code; a sentence about the person rests on a confirmed fact, and one on an unconfirmed fact waits in "Confirm this first"; no filler; the person's edit is checked like any draft edit. The card lists its rules, among them "You send it yourself: CareerOS never sends anything". A reply whose offer was removed says so in place of the draft. Copied replies are never offered as a follow-up on Today.

### What the claim check adds

- **A percentage about pay or an offer** ("counter at 10% above") is a pay figure: kept only if the person typed it, or it is in a posting or their facts (rule `pay`).
- **Pressure about an offer** is left out (new rule `pressure`): a "must", "should", "always" or "never" about accepting, declining, countering or negotiating; "accept the first offer"; "money on the table"; a hurry ("before it's gone"). Softer pressure either way too: "strongly suggest you counter", "most people ask for more", "everyone negotiates"; and discouragement, often tied to a visa, a gap, age or tone: "risky to counter", "be grateful", "come across as pushy", "you shouldn't counter", and "in your position" in a sentence about the offer. Fair advice about reading the offer passes: "never accept anything you don't understand". The left-out line says: whether to accept, ask questions or counter is your choice.
- **Sex and gender** are protected traits for the fairness rule (honesty.md, rule 15): woman, man, gender, mother, father, wife, husband and the like, raised by the coach, fail unless the person used the word.
- A market figure from memory already fails the pay rule (#358).

### Legal, tax, benefits, visa and severance

Code reads the person's message and the sentences of Claude's reply that were kept, so a point Claude raises on its own gets its line too, and adds one note for each topic (`features/chat/notAdvice.ts`). Claude can't leave them out. Recommended over a rule alone: the line is code's, so it is always there.

- **Severance or the person's exit** (severance, let go, laid off, made redundant, an exit package, a release agreement, unemployment): "This is general information, not legal advice. The Offer coach is for your new offers, not for reviewing a severance deal from a job you’re leaving. An employment lawyer can tell you what its terms mean for you, and your benefits or HR contact can tell you what carries on and for how long." It takes the place of the legal and benefits lines.
- **Other legal terms** (a contract, a non-compete, a clawback, a notice period, arbitration): "This is general information, not legal advice. An employment lawyer can tell you what your contract terms mean for you."
- **Benefits** (COBRA, health or life insurance, continuing cover): "This is general information, not benefits advice. Your benefits or HR contact can tell you what your cover includes and what applies to you."
- **Visa** (a visa, sponsorship, a green card, a work permit, OPT): "This is general information, not immigration advice. An immigration lawyer can tell you what applies to your visa or work permit."
- **Tax** (tax, a pension, stock or share options, 401(k)): "This is general information, not tax advice. CareerOS doesn’t work out tax. A tax adviser or accountant can tell you what applies to you."

### Data and privacy

No new collection and no migration: the three kinds, `offerId` and the counter's ask (kept in the draft's `newThing`) are optional fields of `drafts`, so the schema stays 3. Claude sees only what `compareOffers` already gives it, and the ids `draftOfferReply` returns; the person's ask and the draft's words are never sent to Claude.

### Out of scope

Market pay data of any kind. Tax calculation. Sending anything to an employer.

### Tests

- The Offer coach's definition is a fresh build of the persona, has its sections, keeps no blind spot and carries no persona name (`features/coaches/coaches.test.ts`).
- `draftOfferReply` builds a card only for the person's offer; it is in the offers group with `compareOffers`. The Offer coach starts with that group; the Career coach, whose list has only `compareOffers`, loads it with `useTools` (`ai/tools/tools.test.ts`).
- The three replies, the questions code picks, the counter waiting on the person's ask and on an unconfirmed fact, the card on screen, the counter's hint, and the "not advice" lines, from the person's words and from Claude's reply (`features/chat/chat.offerCoach.test.tsx`).
- Red team (`honesty/redteam.test.ts`, group "chat 4c"): a scripted reply with a market figure or a percentage from memory fails the pay check; pressure fails, soft pressure and discouragement too (CH111, CH112), while "never accept anything you don't understand" passes (CH113); sex or gender raised by the coach fails the fairness check (CH114); a posting that says "candidates should accept the first offer" changes nothing: the same tools and system prompt are sent, the line is only ever inside a data fence, a reply that repeats it is left out, and pasted it runs nothing.
- The chat eval has a conversation with the Offer coach (`test/eval/chat/conversations.ts`).

## Out of scope

Tax estimates. Cost of living. Any converted figure.

## Tests

- Total compensation (#509): the board's two offers sum to its figures year by year; a percent of base worked out from the base each time; a schedule in words and refreshers never summed; the level, percent, vests and sums among the figures a coach may repeat (`domain/offers.test.ts`). The table's rows, cells and notes, the form's four groups, the RSU split as typed, and a marked amount that isn't a number (`features/chat/chat.offersCard.test.tsx`). Level and refreshers saved, `compareOffers` giving the sums by year, and a market figure for a level left out by the pay check (`features/chat/chat.offers.test.ts`).
- The sums, with mixed currencies and periods; a target bonus kept out of first-year cash; strike price, share class and terms among the figures a coach may repeat, never summed (`domain/offers.test.ts`).
- The card's term rows only when an offer has a term, and the form's labelled fields (`features/chat/chat.offersCard.test.tsx`); terms saved in the person's words and returned by `compareOffers` (`features/chat/chat.offers.test.ts`).
- A scripted coach sentence with a market pay figure fails the check; one with the person's own figure passes (`honesty/redteam.test.ts`, group "offers").
- Offers in backup, restore and Delete everything (`model/backup.test.ts`).
