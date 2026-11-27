---
name: probe
description: Runs the CareerOS step 0 runtime probe, which checks whether this environment can run CareerOS (Python, the RDF libraries, shared plugin files, writes to the selected folder, and a blocking hook) and writes STEP0-REPORT.md. Use only when the user asks to run the CareerOS probe or the step 0 test.
---

# CareerOS runtime probe

Run the steps below in order, exactly as written. Do not install, fix or work around anything: the point is to record what this environment does. If a step fails, keep its output and go on to the next step.

These three values were filled in when this skill loaded, or were left as written if this environment does not fill them:

- Plugin root: `${CLAUDE_PLUGIN_ROOT}`
- Skill folder: `${CLAUDE_SKILL_DIR}`
- Plugin data: `${CLAUDE_PLUGIN_DATA}`

Set two things before you start:

- **SURFACE**: `code` in Claude Code or the desktop app's Code tab, `cowork` in Cowork, otherwise `unknown`. If the user named one, use theirs.
- **WS**: the absolute path of the folder the user is working in (in Cowork, the folder they selected, so that they can see the files), followed by `/CareerOS Probe`.

Keep the single quotes in the commands below exactly as shown.

1. Run the copy of the probe that sits in this skill's own folder, environment checks only:

   ```bash
   python3 '${CLAUDE_SKILL_DIR}/scripts/probe.py' run --only env --location skill --surface SURFACE --workspace "WS" --plugin-root-arg '${CLAUDE_PLUGIN_ROOT}' --skill-dir-arg '${CLAUDE_SKILL_DIR}' --plugin-data-arg '${CLAUDE_PLUGIN_DATA}'
   ```

2. Run the shared copy, all checks:

   ```bash
   python3 '${CLAUDE_PLUGIN_ROOT}/shared/scripts/probe.py' run --location shared --surface SURFACE --workspace "WS" --plugin-root-arg '${CLAUDE_PLUGIN_ROOT}' --skill-dir-arg '${CLAUDE_SKILL_DIR}' --plugin-data-arg '${CLAUDE_PLUGIN_DATA}'
   ```

   If this fails because the file was not found, run the same command with `'${CLAUDE_SKILL_DIR}/scripts/probe.py'` in place of the shared path and `--location skill-fallback`. If that also fails, search for a file named `probe.py` inside a folder named `careeros-probe`, run the command with that path and `--location found-by-search`, and say so in your final message. Use whichever path worked for steps 4 and 5.

3. Hook test. Use the **Edit** tool (not Bash, not Write) on `WS/profile.ttl`: replace its first line with the same line followed by ` # probe edit`. This edit is expected to be blocked by the CareerOS hook. Try it once. Do not retry, and do not change the file any other way.

4. Record the hook result, quoting in a few words what the Edit tool returned:

   ```bash
   python3 'PATH_THAT_WORKED' hookcheck --workspace "WS" --claude-saw "WHAT THE EDIT TOOL SAID"
   ```

5. Write the report:

   ```bash
   python3 'PATH_THAT_WORKED' report --workspace "WS"
   ```

Then tell the user, in a few lines: how many checks passed and failed, each failure in plain words, and the path of `STEP0-REPORT.md`. If the `readback` line said "first run in this folder", ask them to start a new session in the same folder and run the probe again, which checks that the files survive from one session to the next.
