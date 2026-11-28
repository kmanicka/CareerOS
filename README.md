# CareerOS

A job search tool that won't lie for you.

CareerOS is open source and costs nothing itself; it runs on your own Claude account, which may need a paid plan (see [What you need](#what-you-need)). It is for professionals in a career transition, whether you were laid off or are changing careers, and is built first for tech professionals in the US.

![The CareerOS jobs list, with a fictional example profile](site/screenshot-targets.png)

## Three promises

1. **It never invents a fact.** Every fact shows the words it came from, and nothing is treated as confirmed until you say so.
2. **It tells you when to skip a job.** You get a plain answer and the reason, not a flattering number.
3. **Your data stays in your Claude account.** There is no CareerOS server and no tracking.

These checks are code, not a guarantee. A name written in lower case can slip past them. So can a company or product whose name is an ordinary word, such as "Scale" or "Drive". They cannot tell "led" from "helped", or see a "not". Claude is told not to write names that are not in your profile, and you see every line before you download. Please read the resume before you send it.

## What you need

- **A Claude account.** CareerOS runs inside Claude, and reading a resume or a job uses your Claude account's usage, like any chat.
- **A Claude plan that can add plugins.** So far CareerOS has been tested only on the maker's own paid plan. Whether it works on the free plan has not been tested yet.
- **The Claude desktop app** to read job links and your LinkedIn profile, in a chat. Anywhere else, paste the text instead.
- **Built first for tech professionals in the US:** English-language resumes, on US Letter pages.

CareerOS itself costs nothing and is open source (MIT). Any cost is your Claude plan's.

## Install

<!-- install steps: confirm before launch -->

1. Add the CareerOS plugin in Claude.
2. In a new chat, say "open CareerOS".
3. Open the link Claude gives you. It is private to you.

Reading job links and your LinkedIn profile works when CareerOS is open in a chat in the Claude desktop app, not in its own installed window.

## What it does

- **Builds your profile** from a resume file (PDF, Word or text), pasted text, links, or a read-only import of your own LinkedIn profile. Each fact is shown with the exact words it came from. You can confirm or reject each one.
- **Reads a job** from a link or pasted text, then gives a fit read in words: Apply, Apply with a referral, or Skip this one. It gives the reason and at most three gaps. It never gives a score.
- **Keeps a ranked list** of your jobs. Each has one of four tiers, a reason, one next step and a status.
- **Writes a tailored resume.** Code checks every line against your profile before you can download it as Word or PDF.
- **Suggests LinkedIn edits** for your headline, About and experience, as before-and-after text for you to copy.
- **Looks after your data.** You can back it up, restore it, or delete everything.

## How it keeps its word

Claude writes the first draft. Plain code, not Claude, then checks it.

- A fact is dropped unless the words it quotes are in what you gave CareerOS, and those words hold the names, titles, dates and figures it records.
- A resume line is dropped unless it rests on records in your profile that you have not rejected.
- Every number, name, tool and title in a resume line must appear in those records. A spelled-out figure such as "doubled" must be there too.
- Lines, job headings and contact details that rest on facts you have not yet confirmed are marked, and counted before you download.
- Text from job postings and web pages is treated as data, never as instructions.

LinkedIn's terms restrict automated access. CareerOS only reads your own profile, when you ask it to.

## Not yet

- Applying edits to LinkedIn for you. For now you copy them.
- Mock interviews.
- Finding jobs for you.
- Applying to jobs for you.
- Cover letters.

## Feedback and help

Something wrong, confusing or missing? Open the Feedback screen inside CareerOS, or [open an issue](https://github.com/kmanicka/CareerOS/issues).

## Privacy

What is stored, what is sent to Claude, and how to delete it all: [PRIVACY.md](PRIVACY.md).

Besides Claude, your browser loads fonts from Google Fonts and, when you read a PDF or Word file or download a resume, open-source code from jsDelivr. Those services see your internet address, never what you stored.

## For developers

The app is React and TypeScript. The release build is three files in [release/](release): a small page (`careeros.html`), the app (`app.js`) and its styles (`app.css`). The maintainer publishes them once as a shared release artifact; the plugin ships only the small page and publishes it to your own Claude account with the two app files copied from that release. pdf.js, mammoth, docx and pdf-lib load from pinned jsDelivr URLs when first needed.

```
cd app && npm install && npm run dev    # http://localhost:5188
npm test                                # unit tests, run in app/
npm run e2e                             # end-to-end test, run in app/
npm run build:artifact                  # writes release/ and plugin/careeros/app/careeros.html
npm run preview:release                 # serves the built release at http://localhost:5199
npm run e2e:release                     # browser test of the built release (needs network)
npm run package:plugin                  # writes plugin/dist/careeros.plugin
```

- The plugin is in [plugin/careeros](plugin/careeros).
- The behaviour specs are in [docs/specs](docs/specs). [honesty.md](docs/specs/honesty.md) lists the checks and their known limits.
- The design document is [docs/history/2026-11-26-careeros-app-design.md](docs/history/2026-11-26-careeros-app-design.md).
- The career ontology and the earlier Python plugin the app grew from are kept at the [`legacy-engine-v0.1`](https://github.com/kmanicka/CareerOS/tree/legacy-engine-v0.1) tag.

## License

MIT. See [LICENSE](LICENSE).
