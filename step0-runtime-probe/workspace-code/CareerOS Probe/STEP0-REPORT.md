# CareerOS step 0 report

Generated 2026-11-26T05:54:38+00:00 from 4 probe run(s) recorded in this folder.

## Run 200dc566: code, script in skill

2026-11-26T05:53:31+00:00 · Darwin arm64 · Python 3.15.2 · 3 info, 5 pass

| Check | Result | Detail |
| --- | --- | --- |
| python | PASS | 3.15.2 at /opt/homebrew/opt/python@3.15/bin/python3.15 |
| platform | INFO | Darwin 27.2.0 arm64 |
| cwd | INFO | /Users/kumar/Claude Workspace/CareerOS/step0-runtime-probe/workspace-code |
| plugin-root-from-script | PASS | /Users/kumar/Claude Workspace/CareerOS/step0-runtime-probe/careeros-probe |
| subst:CLAUDE_PLUGIN_ROOT | PASS | /Users/kumar/Claude Workspace/CareerOS/step0-runtime-probe/careeros-probe |
| subst:CLAUDE_SKILL_DIR | PASS | /Users/kumar/Claude Workspace/CareerOS/step0-runtime-probe/careeros-probe/skills/probe |
| subst:CLAUDE_PLUGIN_DATA | PASS | /Users/kumar/.claude/plugins/data/careeros-probe-inline (writable) |
| shell-env-vars | INFO | none of CLAUDE_PLUGIN_ROOT, CLAUDE_PLUGIN_DATA, CLAUDE_SKILL_DIR, CLAUDE_PROJECT_DIR |

## Run a883baa1: code, script in shared

2026-11-26T05:53:33+00:00 · Darwin arm64 · Python 3.15.2 · 5 info, 11 pass, 1 skip

| Check | Result | Detail |
| --- | --- | --- |
| python | PASS | 3.15.2 at /opt/homebrew/opt/python@3.15/bin/python3.15 |
| platform | INFO | Darwin 27.2.0 arm64 |
| cwd | INFO | /Users/kumar/Claude Workspace/CareerOS/step0-runtime-probe/workspace-code |
| plugin-root-from-script | PASS | /Users/kumar/Claude Workspace/CareerOS/step0-runtime-probe/careeros-probe |
| subst:CLAUDE_PLUGIN_ROOT | PASS | /Users/kumar/Claude Workspace/CareerOS/step0-runtime-probe/careeros-probe |
| subst:CLAUDE_SKILL_DIR | PASS | /Users/kumar/Claude Workspace/CareerOS/step0-runtime-probe/careeros-probe/skills/probe |
| subst:CLAUDE_PLUGIN_DATA | PASS | /Users/kumar/.claude/plugins/data/careeros-probe-inline (writable) |
| shell-env-vars | INFO | none of CLAUDE_PLUGIN_ROOT, CLAUDE_PLUGIN_DATA, CLAUDE_SKILL_DIR, CLAUDE_PROJECT_DIR |
| pip | INFO | pip 26.2.2 (231 ms) |
| network:pypi | INFO | pypi.org reachable (HTTP 200) (107 ms) |
| libraries | PASS | rdflib 7.6.0, pyshacl 0.40.2, owlrl 7.6.2, from shared/vendor (249 ms) |
| parse | PASS | 5 files, 4502 triples (52 ms) |
| validate:sample | PASS | sample conforms=True, 0 results (53 ms) |
| validate:invalid | PASS | invalid sample rejected=True, 14 results (expect 14) (27 ms) |
| readback | SKIP | first run in this folder: nothing to read back yet (0 ms) |
| write | PASS | profile.ttl written by rename, journal entry 1, 1207 triples (15 ms) |
| hook:blocks-direct-edit | PASS | hook blocked Edit on profile.ttl; file unchanged / Claude saw: PreToolUse:Edit hook error: Direct edits to profile.ttl are blocked |

## Run dc1e8c39: code, script in skill

2026-11-26T05:54:12+00:00 · Darwin arm64 · Python 3.15.2 · 3 info, 5 pass

| Check | Result | Detail |
| --- | --- | --- |
| python | PASS | 3.15.2 at /opt/homebrew/opt/python@3.15/bin/python3.15 |
| platform | INFO | Darwin 27.2.0 arm64 |
| cwd | INFO | /Users/kumar/Claude Workspace/CareerOS/step0-runtime-probe/workspace-code |
| plugin-root-from-script | PASS | /tmp/claude-plugin-session-16c77c09bdb49473/inline-0-careeros-probe-packaged |
| subst:CLAUDE_PLUGIN_ROOT | PASS | /tmp/claude-plugin-session-16c77c09bdb49473/inline-0-careeros-probe-packaged |
| subst:CLAUDE_SKILL_DIR | PASS | /tmp/claude-plugin-session-16c77c09bdb49473/inline-0-careeros-probe-packaged/skills/probe |
| subst:CLAUDE_PLUGIN_DATA | PASS | /Users/kumar/.claude/plugins/data/careeros-probe-inline (writable) |
| shell-env-vars | INFO | none of CLAUDE_PLUGIN_ROOT, CLAUDE_PLUGIN_DATA, CLAUDE_SKILL_DIR, CLAUDE_PROJECT_DIR |

## Run ed21406a: code, script in shared

2026-11-26T05:54:15+00:00 · Darwin arm64 · Python 3.15.2 · 5 info, 12 pass

| Check | Result | Detail |
| --- | --- | --- |
| python | PASS | 3.15.2 at /opt/homebrew/opt/python@3.15/bin/python3.15 |
| platform | INFO | Darwin 27.2.0 arm64 |
| cwd | INFO | /Users/kumar/Claude Workspace/CareerOS/step0-runtime-probe/workspace-code |
| plugin-root-from-script | PASS | /tmp/claude-plugin-session-16c77c09bdb49473/inline-0-careeros-probe-packaged |
| subst:CLAUDE_PLUGIN_ROOT | PASS | /tmp/claude-plugin-session-16c77c09bdb49473/inline-0-careeros-probe-packaged |
| subst:CLAUDE_SKILL_DIR | PASS | /tmp/claude-plugin-session-16c77c09bdb49473/inline-0-careeros-probe-packaged/skills/probe |
| subst:CLAUDE_PLUGIN_DATA | PASS | /Users/kumar/.claude/plugins/data/careeros-probe-inline (writable) |
| shell-env-vars | INFO | none of CLAUDE_PLUGIN_ROOT, CLAUDE_PLUGIN_DATA, CLAUDE_SKILL_DIR, CLAUDE_PROJECT_DIR |
| pip | INFO | pip 26.2.2 (217 ms) |
| network:pypi | INFO | pypi.org reachable (HTTP 200) (108 ms) |
| libraries | PASS | rdflib 7.6.0, pyshacl 0.40.2, owlrl 7.6.2, from shared/vendor (234 ms) |
| parse | PASS | 5 files, 4502 triples (51 ms) |
| validate:sample | PASS | sample conforms=True, 0 results (51 ms) |
| validate:invalid | PASS | invalid sample rejected=True, 14 results (expect 14) (26 ms) |
| readback | PASS | profile.ttl from run a883baa1 (2026-11-26T05:53:34+00:00, code, Darwin arm64): hash matches, 1207 triples (14 ms) |
| write | PASS | profile.ttl written by rename, journal entry 2, 1207 triples (15 ms) |
| hook:blocks-direct-edit | PASS | hook blocked Edit on profile.ttl; file unchanged / Claude saw: PreToolUse:Edit hook error: CareerOS: Direct edits to profile.ttl are blocked. |

## Failures

None.
