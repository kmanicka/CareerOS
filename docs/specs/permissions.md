# What CareerOS can do

At `#/permissions`: each permission CareerOS asks for, what uses it, and what happens if the person says no. Reached from Settings (under Privacy), and by its address at any time, before anything is set up too. It reads and writes nothing.

There is one entry for each capability in `app/src/runtime/capabilities.json`, in the same order, and a test keeps the two equal. Each entry shows its name, "What uses it", "If you say no", and "Asked for as:" with the capability's key.

| Asked for as | Name | What uses it | If you say no |
|---|---|---|---|
| `sample` | Claude | Reading a resume, a job posting, a link or a LinkedIn profile into facts; the fit read; writing resume lines and LinkedIn edits. Only the text for that task is sent, when asked. | Claude reads and writes nothing. Facts and jobs can still be added by hand, and the sample still shows; there is no fit read and no tailored resume. |
| `db` | Storage | Keeping the profile, jobs, fit reads, resumes, notes and answers in the person's own Claude account. | CareerOS can't open: it has nowhere to keep the data. |
| `user` | Your account id | Keeping the data under the person's own account. Only the id is used. | CareerOS can't open: it can't tell which data is theirs. |
| `desktop` (manifest: `notifications`) | Install as an app | "Install as an app" in Settings; in the installed window only, a notification when a briefing arrives, if turned on in Settings (#540). | CareerOS stays a page in Claude, with no notifications. |
| `downloads` | Downloads | Saving a resume as Word or PDF, and a backup file. | Files don't save; resumes and data stay in CareerOS. |
| `mcp` (`host:claude_browser`: navigate, get_page_text, read_page) | Claude's browser | Opening a job link or a page and reading its text, and reading the person's own LinkedIn profile when asked. Read only; in a chat in the Claude desktop app. | Paste the page text instead. |

Under the list: "CareerOS asks for nothing else. It has no server of its own, sends no telemetry, and the people who made it receive none of your data." and a link, "See a sample first". These match `PRIVACY.md`.
