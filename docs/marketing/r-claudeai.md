Before posting: the install wording is still being finalised, so settle it first; also read r/ClaudeAI's current rules on self-promotion and flair (not checked), and make sure the repository is public.

Title: Built with Claude: an open-source job search app that checks its own resume lines in code

During my own career transition I spent two days rebuilding my resume and LinkedIn profile with Claude. The part that helped most was a rule: nothing about me goes in unless it came from me. I wanted that rule enforced by something other than a prompt, so I built CareerOS.

It is a plugin that publishes a private app into your own Claude account. The app is one HTML file with no server. It stores your data in storage that belongs to the page and calls Claude from the page to read resumes and job postings.

How the honesty checks work. Claude writes the first draft, then plain code checks it:
- A fact is dropped unless the words it quotes appear in the source you gave it.
- A resume line is dropped unless it rests on records you have not rejected.
- Numbers, names, tools and titles in a line must appear in those records.
- Text from postings and web pages is wrapped as data, not instructions.

The checks have known limits. A name in lower case, or a company whose name is an ordinary word, can get through. The app shows every line before you download. The limits are written down in docs/specs/honesty.md.

It does not apply to jobs for you, find jobs, or run mock interviews yet.

It is MIT licensed and costs nothing itself; it needs a Claude account with a plan that can add plugins (tested so far on a paid plan only), and the desktop app to read links. I would like to hear what breaks or confuses you, especially the install.

https://github.com/kmanicka/CareerOS
