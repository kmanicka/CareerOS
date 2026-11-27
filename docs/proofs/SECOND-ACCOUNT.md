# Second-account test

This checks that CareerOS opens for someone other than its maker: a person on another Claude account installs the plugin, opens CareerOS, and tries the first steps. It takes about ten minutes.

## Before you send it (maintainer)

1. Publish the release and put its URL in `SKILL.md` (see "Publishing a release" in `plugin/careeros/README.md`). Make sure the release artifact is shared so anyone with the link can open it.
2. In `app`, run `npm run package:plugin`. It writes `plugin/dist/careeros.plugin`.
3. Send the tester three files: `plugin/dist/careeros.plugin`, `app/fixtures/jordan/resume.txt` and `app/fixtures/jordan/resume.pdf` (the same fictional resume for "Jordan Rivera" as text and as PDF; it contains no real person's details). The PDF step checks that the PDF reader loads inside the real page. Also send the job text in `app/fixtures/postings/acme-senior-pm.txt`, or paste it into your message.

## Steps for the tester

You need the Claude desktop app, signed in to your own account. Nothing here touches your files or your real job search.

1. Open the Claude desktop app.
2. Add the plugin. In Cowork, open **Customize > Plugins > Add > Upload plugin**, and choose the file `careeros.plugin` you were sent. (If you use Claude Code in a terminal instead: unzip `careeros.plugin` into a folder named `careeros`, then run `claude --plugin-dir ./careeros` from the folder that holds it.)
3. Start a new chat and type: `open CareerOS`
4. Claude may ask your permission to publish a page to your account. Say yes. Claude then gives you a link.
5. Open the link.
6. You should see a screen that asks "What are you looking for?". Choose **Skip for now**.
7. On "Add your resume", choose the file `resume.txt` you were sent.
8. Wait for it to finish. When Claude has read the resume, the screen moves on to "Add one job".
9. On "Add one job", paste the job text you were sent and choose **Read pasted posting**.
10. Wait for it to finish. It should open a page for that job.
11. Choose **Profile** in the menu. It should list what was found in the resume, such as jobs, a school and some skills.
12. On Profile, add the file `resume.pdf` you were sent. It should say what it added (it may say most items were already in your profile). Note any message it shows instead.

## What to send back

Copy these lines into a reply and fill them in:

- Did Claude give you a link? (yes / no; if no, copy what Claude said)
- Did the page open? (yes / no)
- Did the "What are you looking for?" screen appear? (yes / no; if no, what did you see?)
- After adding the resume, did the screen move on to "Add one job"? (yes / no; if no, copy any message it showed)
- Did Profile list things found in the resume, such as jobs and skills? (yes / no)
- After adding the job, did a page for the job open? (yes / no)
- After adding `resume.pdf` on Profile, what did it say? (copy the message)
- Any error text, exactly as shown, on the page or in the chat:
- Which app and surface you used (for example: Claude desktop, Cowork; or Claude Code in a terminal):

When you are done you can remove the plugin (Customize > Plugins, open it, choose Remove). To remove the page and what you added, open Settings in CareerOS, choose Delete everything, then remove the CareerOS page from your artifacts list.
