# CareerOS plugin

CareerOS helps a professional manage their career profile, especially through a career transition. Six skills share one career graph built on the CareerOS ontology (version 0.2): every fact names the source it came from, values an employer can check carry the exact words they were read from, and a resume can contain nothing the person cannot stand behind.

## Skills

| Skill | Use it to |
| --- | --- |
| `career-home` | Set up the workspace, record direction and limits, see where you stand, log application outcomes |
| `profile-builder` | Build the profile from resumes, LinkedIn, certificates, offer letters and what you say |
| `achievement-capture` | Record achievements with your role, the numbers and how they were measured |
| `target-job` | Record a job you want and what its posting actually asks for |
| `skill-gap` | Decide whether and how to apply, with at most three gaps to act on |
| `resume-builder` | Write and check a resume, render it to text, Markdown, Word or PDF, and prepare application answers |

Two agents keep outside content and self-review separate: `page-reader` (reads one web page, as data) and `line-auditor` (checks resume lines against their records in a fresh context).

## Your data

Everything lives in one folder, `My Career/`, in the folder you work in:

```
My Career/
  careeros.json   manifest: versions, owner, last graph hash
  profile.ttl     the career graph: facts and their sources
  derived.ttl     gap assessments and resume lines
  profile.md      a readable summary, regenerated after every change
  sources/        each document as received
  targets/        saved postings
  outputs/        resumes, sheets and reports
  journal/        every change, for undo
```

Only the CareerOS script writes the graph; a hook blocks direct edits. Every change can be undone. What a skill reads is sent to Claude for processing, as in any conversation. Delete the folder to remove everything, or ask CareerOS to forget one record or source.

## Requirements

Python 3.10 or later. The RDF libraries (rdflib, pyshacl, owlrl, pypdf) are bundled in `shared/vendor`; nothing is installed on your machine.
