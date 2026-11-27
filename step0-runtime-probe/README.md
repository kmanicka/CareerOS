# Step 0: runtime proof

Step 0 checks that CareerOS can run where it is meant to run before any other build work starts. A one-skill probe plugin tests Python, the bundled RDF libraries, shared plugin files, atomic writes to the folder, read-back in a new session, and a hook that blocks direct edits to the graph.

## Results so far

| Surface | Result |
| --- | --- |
| Claude Code (CLI 2.1.330, same engine as the Code tab), from the folder and from the packaged file | Passed: 50 checks over 4 runs in 2 separate sessions, 0 failures. Report: [workspace-code/CareerOS Probe/STEP0-REPORT.md](workspace-code/CareerOS%20Probe/STEP0-REPORT.md) |
| Cowork | Not run. Agreed on 2026-11-26: CareerOS is supported in the Code tab only until this probe passes in Cowork. Unverified in Cowork: the plugin root and plugin data paths, Python and the bundled libraries, the blocking hook, and network access. Run the steps below before CareerOS is used in Cowork |

What the Claude Code runs established:

- `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_SKILL_DIR}` and `${CLAUDE_PLUGIN_DATA}` are filled in in skill text. None of them is set in the shell, so skills must pass paths to scripts as arguments.
- A packaged plugin is unpacked to a new temporary folder each session. State must never be kept in the plugin folder. `${CLAUDE_PLUGIN_DATA}` stays the same between sessions and can be written to.
- The bundled libraries (rdflib 7.6.0, pyshacl 0.40.2, owlrl 7.6.2, resolved for Python 3.10 and later) load on Python 3.15. With them bundled, nothing has to be installed on the person's machine.
- Loading the libraries takes about 0.25 s, validating the sample graph about 0.05 s, and an atomic write about 0.015 s.
- The hook blocked Claude's direct Edit on `profile.ttl` both times, and the file was unchanged.
- The plugin is 428 files and 15 MB unpacked, 3 MB packed. Cowork's documented limit is 5,000 files and 200 MB.

## Run it in Cowork

1. In the Claude desktop app, open Cowork, then **Customize > Plugins > Add > Upload plugin**, and choose `dist/careeros-probe.plugin`.
2. Start a Cowork session with the folder `step0-runtime-probe/workspace-cowork` selected, and type: `Run the CareerOS probe. Surface: cowork.`
3. Start a second, new Cowork session on the same folder and type the same line. This checks read-back across sessions.
4. Tell me it is done. I read `workspace-cowork/CareerOS Probe/STEP0-REPORT.md` and write up what Cowork can and cannot do.
5. Remove the plugin afterwards: Customize > Plugins, open it, and choose Remove.

## Files

- `careeros-probe/`: the plugin source. `shared/scripts/probe.py` is the probe, and `hooks/guard.py` is the hook.
- `build.sh`: bundles the libraries, copies the ontology and samples, validates and packages the plugin.
- `dist/careeros-probe.plugin`: the packaged plugin.
