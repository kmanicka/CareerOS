# Sample

Three made-up people in tech and their made-up jobs, at `#/sample`, so a sceptic can see what CareerOS does before uploading anything (#70, #508, design `docs/design/2.5/us-tech.html`).

## The people
"See someone like me" picks one of three, the engineer first:

- **A laid-off backend engineer** (default): "A sample: Jordan Lee, a backend engineer, made up". One job, **Staff Backend Engineer, Payments at Stripe** (Seattle, or remote in the US): "Apply, with a referral", its reason, and what the job asks for with each result and note. No deal-breakers: the job is remote in the US and asks nothing about work authorisation.
- **A product manager**: "A sample: Maya Patel, a product manager, made up". Maya has the facts Jordan Rivera has in the test fixtures, under her own name. Two jobs, with the tailored resume and the line the check left out (below).
- **A new grad on OPT**: "A sample: Wei Chen, a new grad on OPT, made up". One job, **Data Engineer I at Datadog** (New York, hybrid), which leads with "Deal-breakers first": Work authorisation (Met, "On OPT now, with the STEM extension to come"), Sponsorship ("Sponsors", with the posting's words in quotes) and Location and office days (Met, "New York, 3 days a week"); then "Apply" and what the job asks for, without the must-haves already shown above.

Each person has a note naming them ("This is a sample. Jordan Lee and this job are made up. Nothing here was sent to Claude, and nothing is saved."), a one-line introduction, and their profile. Each job's title is the role, then the company ("Data Engineer I at Datadog"). Every picker option is 44px high, and the picker wraps on a phone.

## What it shows
- A neutral "Sample" tag and the person's title.
- How it was made: "Claude's answers on this page were written ahead of time. CareerOS's code checked them the same way it checks every answer Claude gives you: each resume line against the facts it rests on, and each fit read against the profile."
- "Start with your own resume", at the top and the bottom, goes to `#/start`.
- For the product manager, **Senior Product Manager, Billing at Harbor Pay**: the verdict "Apply" and its reason, what the job asks for with each result ("You have this", "Partly", "New to you") and its note, and the tailored resume laid out as on a real job (name, contact, Professional Summary, Work Experience by position, Skills, Education).
- **Left out by the check**: the one line Claude's answer had that the check refused, struck through and tagged "Left out", with the reason ("A figure in it isn't in the facts this line rests on.") and the fact it rests on. The line says $3M in one quarter; the fact says $2.4M in two quarters.
- **Group Product Manager, Logistics Platform at Globex**: the verdict "Skip this one" with its reason, and what the job asks for.
- **The person's profile** ("Jordan's profile"): every fact the lines and reads are checked against.

## How it stays honest
- The data is in `features/sample/sampleData.ts` (the product manager: Maya Patel, with example.com email and a 555 number, two made-up jobs, and Claude's answers written ahead of time) and `features/sample/samplePeople.ts` (the engineer and the new grad, each with one job, a fit read written ahead of time and, for the new grad, what they said about the deal-breakers).
- Every reason and note is written so the real check keeps it word for word; a test fails if the check would change one.
- The deal-breakers, and the one verdict, come from `jobVerdict` in `domain/dealBreakers.ts`, as on a real job: "Sponsors" is read from the posting's own words, and Wei's answers (needs sponsorship; can be in the office 3 days a week) settle the rest.
- `buildSample()` and `buildOthers()` run those answers through `checkAnswer` in `ai/task.ts`, the same schema and check every real answer from Claude goes through (`runTask` uses it too), and lays the resume out with `arrange` from `export/resumeModel.ts`. If a check changed, what the sample shows would change with it.
- It never calls Claude, and never reads or writes the person's store: it is worked out in memory each time the screen opens. A person with data sees none of it here, and none of the sample mixes into theirs.
- It opens from Getting started ("See a sample first") and writes nothing; "Start with your own resume" goes back to Getting started (`#/start`), where the person left it.
