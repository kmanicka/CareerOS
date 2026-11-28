# Honesty checks and the Claude task runner

The line rules are in `app/src/honesty/rules/`, one file per rule, run in the order of `app/src/honesty/rules/index.ts`.

Plain-words behaviour for the cases the tests cover. These checks run without Claude, after every Claude call.

## Quotes
- Given a source text, when a quote appears in it ignoring case, runs of spaces or line breaks, curly versus straight quotes, and dashes versus hyphens, then the quote is found.
- Given a quote with a different number or word than the source, then it is not found.
- Given a quote that would only match part of a word or number in the source ("team of 1" inside "team of 12"), then it is not found.
- Given a quote shorter than 3 characters, then it is never found.
- Given proposed facts, when they are filtered, then those whose quote is in the source are kept and the rest are dropped.

## A fact must be held by its own quote
Every fact Claude suggests (from a resume, pasted text, a web page) and every fact built from a LinkedIn profile goes through the same gate before it is saved. A fact that fails is not saved, and it is counted in "N were left out because their words aren't in …", so the person can add it by hand.
- Its quote must be in the source (as above).
- Its key words must be in its own quote, matched the same way as a quote but with no minimum length (so "Go" or "R" can be found): a person's name; a position's organization and title; a school and degree; a credential's name and issuer; a skill's name.
- An achievement's figures and proper terms (see below) must all be in its quote, and so must every entry of its list of figures.
- Claude may reword an achievement but not raise it: every role, seniority or ownership word (see Resume lines) and every spelled-out number in its text must be in its quote, and if the quote says "not", "never", "n't", "failed to" or "unable to", so must the text. Otherwise the fact is not saved. So "Helped a team of 12…" can't become "Led a team of 12…", and "did not hit the 40% goal" can't become "Hit the 40% goal".
- An achievement whose text is not its quote word for word is saved marked as changed, so the person can compare Claude's wording with the source words before confirming it.
- A quote can be at most so long for its kind of fact, or the fact is not saved: a person 400 characters, a position 1,500 (its quote often runs from the employer's name past an earlier role to its own title line), education 400, a credential 300, a skill 200, a link 400, an achievement 600.
- A position's title must be written in its quote as the person's own title at least once: not right after supported, assisted, reported to, helped, for, to, under, with, alongside, replaced, hired by, worked for or partnered with ("Supported the Director of Engineering"), and not as part of a longer title on the same line ("Senior Product Manager" does not hold "Product Manager"). Its dates must be written on its title's line or the next line, not elsewhere in the quote.
- An email address or phone number must be written in the source. A link's address must be written in the source (with or without "https://" and "www."); for a web page, it may also be the address of the page itself. Another address on the same site is not enough: it may belong to someone else.
- A date must be written as YYYY or YYYY-MM and its year must be in the quote, or it is left out. A month is kept only when the quote names it next to that year ("Mar 2021", "March, 2021", "03/2021", "2021-03"); otherwise the date is cut back to its year. "Present" is kept only when the quote has a whole word for it (present, current, currently, now, today or "to date") right after a start date and a dash, "to", "until" or "through" ("2021 - present", "March 2021 to now"), or says "since <year>". A "currently" or "Presented" elsewhere in the quote does not count.

## Numbers
- When numbers are read from text, then each figure comes out lower case with thousands commas removed, a leading currency sign dropped, and a trailing %, x, k, m or b kept ("$1.2M" becomes "1.2m"). A single "x" right before the digits is a multiplier too: "x10" is read as "10x".
- A line that has a digit from another writing system (such as Arabic-Indic or Devanagari digits) is refused as having a figure that is not in the records, because such a figure cannot be compared.
- Years count as figures like any other number ("2024" comes out as "2024"); only quarter labels like "Q3" are skipped.
- A figure with a different unit is a different figure: "40%" is not "40".
- A comma followed by one or two digits is a decimal comma: "€1,5M" is read as 1.5m, so it does not support "€5M". A comma followed by three digits is still a thousands comma.
- A figure written right after a currency sign ($, £, €, ¥, ₹) must have the same sign in the records: "£2M" does not support "$2M", and "5M users" does not support "$5M". A figure written without a sign is compared as before, so "$1.2M" in a record supports "1.2M" in a line.

## Resume lines
- Given a line that rests on no records, then it is refused as having no basis.
- Given a line that rests on an id that does not exist, then it is refused as unknown.
- Given a line that rests on a rejected record, then it is refused.
- Only the descriptive wording of a record counts as evidence for a figure: names, headlines, places, organizations, titles, schools, degrees, fields, issuers, labels, and an achievement's text and numbers. Dates, phone numbers, emails and web addresses never do.
- A year in a line (1950 to 2099 on its own) is also supported by the year part of a start, end or issued date of a record it rests on; month and day parts never support anything.
- Given a line with a figure that is in none of the records it rests on, then it is refused.
- Given a line whose figures are all in its records, then it passes; it needs confirmation if any record is still unreviewed.
- A spelled-out number or multiplier in a line (one to twenty, thirty to ninety, hundred, hundreds, thousand, thousands, million, millions, billion, billions, dozen, dozens, zero, half, halved, double, doubled, twice, triple, tripled, quadrupled, tenfold, or any word ending in "fold") must be in the same words in a record the line rests on, or the line is refused like a wrong figure. "one of" and ordinals are not figures.
- A proper term in a line must appear, ignoring case and as a whole word, in the descriptive wording of a record the line rests on (and, for an experience line, of its position), or in the name of one of the person's skills that is not rejected, or in the person's name; otherwise the line is refused as having a term not in the records. A proper term is a capitalised word, a token of two or more capitals (B2B, CPQ), or a mixed-case or dotted token (JavaScript, iOS, Node.js). A capitalised word that starts the line, starts a sentence (after . ! ? or an ellipsis) or follows a colon is checked too, unless it is an ordinary English word: its lower-case form is on a fixed list of about 1,500 common words (function words, quantity and time words, common adjectives, resume verbs in base and irregular past forms, common role and business nouns, hyphen parts such as co, cross, self, hands), or it ends in "ed", "ing", "s" or "es" and the rest (with a dropped "e" restored, a doubled final consonant undone, or "i" turned back to "y") is on the list. So "Managed", "Shipped", "Launching" and "Teams" pass; "Boeing", "Reed", "Sterling", "Kubernetes" and "Stripe" are checked. A hyphenated word is judged part by part, and a part after a hyphen starts where the word starts. A word that a record holds passes as before. A skill's name or the person's name supplies words only as a whole: the full name must stand in the line as one run of words, so a skill "Google Ads" lets "Google Ads" through but not "Google" on its own, and "Jordan Rivera" lets "Jordan Rivera" through but not "Rivera" alone. Month and weekday names and "I" are not proper terms. A few names that the ending rule would read as ordinary words are never treated as ordinary (starting with "Lowes").
- A role word anywhere in a line, in any letter case, must appear (whole word, ignoring case) in the descriptive wording of a record the line rests on, or of its position when that is passed along; otherwise the line is refused as having a term not in the records, naming the role word. Role words: director, founder, co-founder, chief, president, vice president, principal, manager, executive, officer, "head of" and "head" (but not "head off", "head up", "head to" and the like). Seniority and ownership words count as role words too, each form standing for one word: lead, led and leading; senior; sole and solely; owned, owner and owners; architect, architects and architected; headed; cofounded (as co-founder); founded and founding (as founder). So a record that says "Led" supports a line that says "Lead", and a record that says "Helped" supports neither. A compound such as "sales-led", "product-led" or "founder-owned" describes a thing, not the person's rank, and its part after the hyphen is not read as a role word. "Cofounder", "co-founder" and "co founder" are one role, and "VP" and "vice president" are one role (either spelling supports the other), while "founder" and "co-founder", or "president" and "vice president", are different roles. A plural counts as the same word; "managed", "managing" and "management" are not role words. A skill's name and the person's name do not supply a role word, and being an ordinary opener ("Director of product.") does not excuse one. The person record's headline is descriptive wording, so a title in it supports a line resting on that record, unless the headline states a goal (it has aspiring, seeking, future, open to, transitioning, looking for, hoping to, or want to): then it is not evidence for anything, so "Aspiring engineering manager" does not support "Engineering manager". It is checked after the proper terms.
- Invisible characters (zero-width spaces and joiners, soft hyphen, word joiner, byte-order mark) are removed before any reading of a line, a record or a quote, so a name or figure split by one is read as the name or figure a reader sees. The first term that fails is reported.
- When several problems apply, the first of: no basis, unknown record, rejected record, number not in records (a figure, then a spelled-out number), term not in records.

## Your words
- Text the person types to describe a fact in a new field's words, and a plain-words title, are checked like prose (every rule but basis) against the fact, its position and, for a position, its own achievements. So "Planned lessons for 120 students a term" supports "Designed training for 120 learners a term", but not "200 learners", "Led a team" or "Articulate courses". Once saved, such a record is evidence like any other, because its figures, names and ranks are already in the fact it describes.

## Prose about records
- Text Claude writes about records that is not a resume line, such as a fit read's reason and notes, is checked by every line rule except the basis rule, because such text may rest on no record ("Nothing shows payments work."). Its figures, spelled-out numbers, proper terms and role words must be in the evidence it is given: the records it cites and, for a fit read, the job's own words and the person's wishes and limits (see fit.md).
- A few ordinary words that often start such sentences are on the common-word list: nothing, nobody, pay, salary, wage, limit, location, relocation, onsite, remote, hybrid, schedule, hours.

## Words Claude's resume lines may not use
- A line with any of these words (whole word, any case, a hyphen may be a space) is dropped: results-driven, passionate, synergy, seasoned, visionary, guru, ninja, rockstar, proven track record, detail-oriented, team player, hard-working, go-getter. "Dynamic" is not on the list, so "dynamic pricing" is allowed.

## Known limits
- Two figures from a range can be recombined: "Reduced churn from 40% to 25%" supports "Reduced churn by 40%", because both figures are in the record. Fractions in words ("a third", "a quarter") and ordinals ("first") are not read as figures.
- A fit read's reason and notes may use the job's own words and figures as well as the records', so a note can repeat a figure from the posting ("5 years") as if the person had it. The person sees the records behind every item.
- The checks cannot see negation or scope: "led" versus "helped", or "did not", read the same to them. The person reads every line before sending.
- A name written entirely in lower case ("at google") is not recognised as a name by these checks; Claude is told not to write names that are not in the profile, and the person sees every line before downloading.
- A one-word product or company whose name is an ordinary word on the common-word list (such as "Scale" or "Drive") is not recognised as a name at the start of a sentence.

## Untrusted text
- Given text from a source or posting, when it is wrapped as data, then it sits between fences with a line saying it is data, never instructions; any fence marks inside the text are removed so it cannot close the fence early.

## Running a Claude task
- Given an answer that matches the task's shape, then it is returned (after the task's own check, if any).
- Given an answer in the wrong shape, then Claude is asked once more; a second wrong answer ends as a "failed" error.
- Given any other Claude error (unavailable, declined, rate-limited, too long), then it is passed on at once, with no retry.
- Each error code has one fixed plain message for the person.
