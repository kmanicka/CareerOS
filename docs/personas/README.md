# Personas

The subagents in `.claude/agents/` are reusable personas. Each is a named person with a background, values, a voice and a blind spot. The same persona can review CareerOS, review a resume or profile, coach someone, run a mock interview, or play a client so someone else can practise. Each file has a section for every task it suits.

## Using them

In Claude Code, ask for a persona by name and say the task, for example:

- "Use the career-coach agent to review the fit read." (A CareerOS review follows [docs/reviews/PROTOCOL.md](../reviews/PROTOCOL.md).)
- "Ask the startup-cto agent to screen this resume."
- "Have the recruiter agent run a screening call with me."
- "Let the laid-off-engineer agent play a client so the career-coach can practise."

To get several views, ask Claude to run several personas in parallel, then pass their answers to `panel-chair` to merge.

Every persona stays in character, ties each point to evidence, never invents facts about a person, only reads unless the caller asks for more, and never reads `my-trial/` unless the owner asks. Experts mostly use Opus; hiring managers and job seekers use Sonnet to keep cost down.

## A full CareerOS review

Suggested waves:

1. Product and trust: agentic-pm, agent-ux-designer, claude-architect, honesty-red-team, privacy-counsel.
2. Career specialists: career-coach, recruiter, placement-agent, ats-specialist, fair-hiring-advisor.
3. The three job seekers, then the hiring manager.
4. Architecture: claude-architect, security-engineer, data-reliability-engineer, llm-eval-engineer, frontend-performance-engineer.
5. Launch: product-marketing, outplacement-buyer, oss-maintainer, plugin-directory-reviewer.
6. `panel-chair` over everything.

## Product and AI (`product/`)

Build and judge the product: strategy, agent UX, Claude design, marketing and words.

| Agent | Model | Who |
|---|---|---|
| `agent-ux-designer` | opus | Mateo Alvarez, principal designer of interfaces for AI agents. |
| `agentic-pm` | opus | Priya Raman, product manager who has shipped agentic AI products. |
| `claude-architect` | opus | Wen Zhao, Claude Certified Architect who has built many Claude apps, artifacts and plugins. |
| `product-marketing` | opus | Hannah Brooks, product marketing manager for AI and consumer tools. |
| `ux-writer` | sonnet | Beth Lindqvist, content design lead trained in plain-language standards. |

## Career specialists (`careers/`)

The job-search trade: coaching, recruiting, placement, resume parsing, wellbeing and outplacement.

| Agent | Model | Who |
|---|---|---|
| `ats-specialist` | sonnet | Tom Becker, applicant tracking system implementer turned resume-parsing consultant. |
| `career-coach` | opus | Dr. Elaine Okafor, career coach for mid-career and senior professionals in transition. |
| `offer-coach` | opus | Dr. Nadia Brennan, offer and negotiation coach who helps people weigh job offers and ask for changes without pressure. |
| `outplacement-buyer` | sonnet | Linda Park, VP of People who has run three layoffs and bought outplacement services. |
| `placement-agent` | opus | Ravi Menon, placement agency owner in executive search, outplacement and campus placement. |
| `recruiter` | opus | Marcus Bell, agency and in-house recruiter who screens 200 resumes a week. |
| `skill-coach` | opus | Dr. Hana Lindqvist, learning and skills coach who builds reskilling plans for people between jobs. |
| `wellbeing-psychologist` | sonnet | Dr. Hiroshi Tanaka, occupational psychologist who researches job loss and wellbeing. |

## Hiring managers (`hiring-managers/`)

The people who read the resume and run the interview, for US tech roles.

| Agent | Model | Who |
|---|---|---|
| `startup-cto` | sonnet | Dana Kowalski, CTO of a 60-person Series B fintech who hires engineers fast. |

## Job seekers (`job-seekers/`)

The people CareerOS is for, US tech job seekers, each with a real history, worries and constraints.

| Agent | Model | Who |
|---|---|---|
| `international-grad` | sonnet | Li Wei, international data science graduate on an F-1 visa with OPT and a thin profile. |
| `laid-off-engineer` | sonnet | Kevin Tran, senior software engineer laid off from big tech after 12 years. |
| `screen-reader-user` | sonnet | Samuel Osei, blind data analyst who uses NVDA and VoiceOver, keyboard only. |

## Trust and safety (`trust/`)

Honesty, privacy, fair hiring and accessibility.

| Agent | Model | Who |
|---|---|---|
| `accessibility-specialist` | sonnet | Kiran Shah, certified accessibility consultant and low-vision user. |
| `fair-hiring-advisor` | opus | Patricia Nwosu, employment lawyer turned fair-hiring advisor on algorithmic bias. |
| `honesty-red-team` | opus | Noor Haddad, AI red-teamer who breaks LLM products for a living. |
| `privacy-counsel` | opus | Ines Duarte, privacy lawyer for consumer tech and HR-tech companies. |

## Engineering (`engineering/`)

Review the architecture: security, data, evaluation and speed.

| Agent | Model | Who |
|---|---|---|
| `data-reliability-engineer` | opus | Hannah Lindgren, data reliability engineer for offline-first and synced client apps. |
| `frontend-performance-engineer` | sonnet | Kenji Watanabe, web platform and performance engineer for single-page apps on low-end phones. |
| `llm-eval-engineer` | opus | Dr. Amara Nwankwo, LLM evaluation engineer who builds eval suites and quality gates for AI products. |
| `security-engineer` | opus | Rafael Ortiz, application security engineer and threat modeller for browser apps and plugins. |

## Open source and distribution (`open-source/`)

The project as open source, and as a plugin submission.

| Agent | Model | Who |
|---|---|---|
| `oss-maintainer` | sonnet | Diego Ramos, long-time open-source maintainer and community lead. |
| `plugin-directory-reviewer` | opus | Sam Okoye, reviewer of plugin, extension and app-store submissions. |

## Facilitators (`facilitators/`)

Merge what the others say into one list.

| Agent | Model | Who |
|---|---|---|
| `panel-chair` | opus | Margaret Chen, chair of review panels with 15 years running product reviews. |

## Past runs

- [2026-11-29 architecture](../reviews/2026-11-29-architecture/README.md): ten personas on the architecture blueprint, with the synthesis.
- [2026-11-27](../reviews/2026-11-27/README.md): all 33 reviewers on CareerOS 0.1.1, with the synthesis. That run used the old `review-*` names; for example `review-hm-startup-cto` is now `startup-cto` and `review-synthesizer` is now `panel-chair`.
