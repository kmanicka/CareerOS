# CareerOS probe

A throwaway plugin for step 0 of the CareerOS build. It checks whether this environment can run CareerOS and writes a report. It does not touch any real career data.

## What it checks

- Python is available, and which version.
- Whether `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_SKILL_DIR}` and `${CLAUDE_PLUGIN_DATA}` are filled in when the skill loads.
- Whether a script in the plugin's shared folder and a copy in the skill's own folder both run.
- Whether the bundled copies of rdflib, pyshacl and owlrl load, and whether they validate the CareerOS sample graph (it should pass) and a deliberately broken sample (it should fail).
- Whether a file written atomically into the selected folder can be read back in a later session.
- Whether the plugin's hook blocks a direct edit to a graph file.

## How to use it

Ask Claude to "run the CareerOS probe". It creates a folder called `CareerOS Probe` in the folder you are working in, runs the checks and writes `STEP0-REPORT.md` there. Run it a second time in a new session to check that the files survive between sessions.

## Removing it

Uninstall the plugin when the test is done. The hook only acts on `.ttl` files inside a folder that holds `careeros.json`, but it loads in every session while the plugin is installed. Delete the `CareerOS Probe` folder whenever you like.
