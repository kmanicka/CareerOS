# First run

Plain-words behaviour for the cases the tests cover. A new person goes from nothing to a fit read and a tailored resume in one sitting. Progress is read from the data, never stored as a step number, so leaving and coming back always lands on the first thing still to do.

## When it shows
- Given there are no sources, no records and no targets, and setup was not skipped, then every screen except the gallery and Settings shows the first-run flow, at `#/start`.
- Given there is any data, then the flow does not show on its own. Going to `#/start` by hand with every step done goes to Today.
- Given the person uses "Set up later", then the direction is recorded as skipped, setup is marked as skipped, and the flow does not come back.

## The three steps
- A stepper shows "What are you looking for?", "Add your resume", "Add one job", with one calm line under it: "This takes about ten minutes. You can stop and come back."
- Step 1 also says who CareerOS is built for and what reading links needs: "Built first for tech professionals in the US: English-language resumes on US Letter pages. Reading job links and your LinkedIn profile needs a chat in the Claude desktop app; anywhere else, paste the text."
- Step 1 has two free-text fields, "What kind of role do you want next?" and "Anything you won't accept? (pay, location, hours)", and the buttons "Continue" and "Skip for now". Both save the direction (skipped is true for "Skip for now") and move on.
- Step 1 is done when a direction is saved, answered or skipped.
- Step 2 is "Add your resume": a file and a paste box, the same as on the profile screen. It is done when a resume source exists or any record that is not rejected exists.
- Step 3 is "Add one job": a link and a paste box, the same as on the Jobs screen. It is done when a target exists.
- Every step has a quiet "Set up later" link, in the readable grey.
- Step 2 offers only "Add a resume file" and "Paste your resume". Links and LinkedIn are on Profile. When Claude leaves some suggestions out because their words were not in the resume, the step stays open, says how many, and offers "Add by hand"; "Continue" moves on.
- Leaving and returning resumes at the first step that is not done.

## When Claude is not available
- Step 2 and step 3 show the same plain notice as the screens they reuse. A fact can be added by hand, and a job can be added by company and role. "Continue" moves past step 2 once it is done by data.

## After the job is added
- The person is taken to that job. The fit read starts by itself, once. When it is done, "Write resume" is offered, as on every job. If there is nothing to read (no requirements, or no profile), nothing starts by itself.
