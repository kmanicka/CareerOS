# CareerOS Ontology

A formal model of one person's career: where they have been, what they can do, where they want to go, how they are getting there, and who is helping. Since version 0.2 it also records where every fact came from. It is written in OWL 2 (Turtle), validated with SHACL, and proven against 27 competency questions in SPARQL.

Version 0.2.0 · 119 classes · 154 object properties · 134 datatype properties · 262 controlled values · 136 checks

## Files

| File | What it is |
|---|---|
| [careeros.ttl](careeros.ttl) | Core schema: classes, properties, axioms. Sections 23 to 33 are the 0.2 additions |
| [careeros-vocab.ttl](careeros-vocab.ttl) | Controlled vocabularies: proficiency and seniority scales, statuses, types |
| [careeros-shapes.ttl](careeros-shapes.ttl) | SHACL shapes: what a valid record looks like |
| [careeros-align.ttl](careeros-align.ttl) | Optional mappings to schema.org, ESCO, FOAF, W3C ORG and PROV |
| [examples/sample-career.ttl](../examples/sample-career.ttl) | A complete fictional career graph (Jordan Rivera, Senior PM), with its sources and claims |
| [queries/](../queries/) | 27 competency questions as SPARQL |
| [tests/validate.py](../tests/validate.py) | End-to-end checks; [tests/invalid-sample.ttl](../tests/invalid-sample.ttl) holds deliberately bad data |
| [tools/migrate_0_1_to_0_2.py](../tools/migrate_0_1_to_0_2.py) | Brings a 0.1 career graph forward to 0.2 |
| [releases/0.1.0/](../releases/0.1.0/) | The 0.1 release, frozen, which the migration is tested against |

## The model at a glance

Everything hangs off `Person`. Eleven modules:

| Module | Main classes | Answers |
|---|---|---|
| Agents and context | `Person`, `Organization`, `Location` | Who and where |
| Work history | `Role`, `Position`, `Project`, `CareerEvent` | Where have I been, at what scope? |
| Skills | `Skill`, `SkillProficiency`, `SkillRequirement` | What can I do, and what is asked for? |
| Qualifications and learning | `Qualification`, `Credential`, `LearningActivity` | What have I earned, what am I learning? |
| Evidence | `Achievement`, `Metric`, `Award`, `Artifact` | What can I show for it, and would it survive questions? |
| Direction | `CareerVision`, `TransitionProfile`, `Goal`, `ActionItem`, `PreferenceProfile`, `ApprovedStatement` | Where am I going, within what limits, and how do I explain it? |
| Job search | `Opportunity`, `Requirement`, `Application`, `Interview`, `Offer`, `ScreeningProfile`, `WorkAuthorization` | What am I pursuing, and do I pass its gates? |
| Assessment and documents | `GapAssessment`, `GapItem`, `CareerDocument`, `ResumeLine` | How far am I from a target, and what does each resume line rest on? |
| Compensation | `CompensationPackage`, `CompensationComponent`, `SalaryBenchmark` | What am I paid, what is on offer, what will I say? |
| Network | `Relationship`, `Interaction` | Who helps, and am I keeping in touch? |
| Provenance | `Source`, `Claim`, `OpenQuestion` | Where did each fact come from, and what is still unsettled? |

```mermaid
flowchart LR
    Person((Person))

    subgraph Work
        Position -- atOrganization --> Organization
        Position -- inRole --> Role
        Role -- progressesTo --> Role
    end
    subgraph Skills
        SkillProficiency -- ofSkill --> Skill
        SkillRequirement -- ofSkill --> Skill
        Achievement -- demonstratesSkill --> Skill
        Achievement -- hasMetric --> Metric
    end
    subgraph Search
        Application -- forOpportunity --> Opportunity
        Opportunity -- hasRequirement --> Requirement
        GapAssessment -- assessesTarget --> Opportunity
        GapAssessment -- hasGapItem --> GapItem
        GapItem -- forRequirement --> Requirement
    end
    subgraph Provenance
        Claim -- claimAbout --> Position
        Claim -- derivedFrom --> Source
        OpenQuestion -- aboutClaim --> Claim
    end

    Position -- heldBy --> Person
    SkillProficiency -- proficiencyOf --> Person
    Achievement -- achievedBy --> Person
    Application -- submittedBy --> Person
    GapAssessment -- assessmentOf --> Person
    Position -- derivedFrom --> Source
    CareerDocument -- hasLine --> ResumeLine
    ResumeLine -- restsOn --> Achievement
```

The joins that make the model useful:

- **Skill gap.** `SkillProficiency` and `SkillRequirement` share a parent (`SkillStatement`) and a ranked level scale, so what a person has can be compared level for level with what a role or opening requires. Requirements also carry a tier (gate, core, listed, boilerplate), so a gate or a core skill is not outweighed by boilerplate.
- **Network × search.** Contacts are `Person`s with their own `Position`s, so "who do I know at a company with an opening" is a plain graph join.
- **Fact × source.** Every record names its `Source`, and each value an employer can check has a `Claim` holding the words it was read from and whether the person has reviewed it. A resume line points at the records it rests on, so "can I stand behind this line?" is a query.

## Conventions

- **Record → person.** Every record points to its owner (`heldBy`, `goalOf`, `achievedBy`, …). All such properties are sub-properties of `cos:concernsPerson`, so with RDFS inference "everything about this person" is one pattern. Exactly one person in a graph is marked `cos:isCareerOwner true`; everyone else is a contact.
- **Every record names its source.** `cos:derivedFrom` links a record to the `cos:Source` it was read from: a resume, a LinkedIn export, a posting, a certificate, or what the person said in a session. One opening seen on two boards is one `Opportunity` derived from two sources.
- **Checkable values have claims.** For the career owner's positions, credentials and metrics, each value of employer, title, dates, qualification or result has a `cos:Claim` with the same value. The value also sits on the record as a plain triple, so queries read it directly. A competing value lives only in its claim, marked `Rejected`, so it is never proposed again.
- **Whole → part for value objects.** Skill requirements, compensation components, path steps, metrics, gap items and resume lines hang off their parent via `has…`. Since 0.2 they have names, never blank nodes, so a later session can point at one.
- **N-ary facts are classes.** `Position` is person × organization × role × time; `SkillProficiency` is person × skill × level; `Claim` is record × property × value × source. A promotion starts a new `Position`.
- **Type versus instance.** `Role` is the archetype ("Senior Product Manager"), `Position` the tenure. `Qualification` is the kind ("MBA"), `Credential` the person's copy of it.
- **Enumerations are individuals** named `<Class>_<Value>`, e.g. `cos:ProficiencyLevel_Expert`. Ordered scales carry `cos:rank`; statuses carry `cos:isTerminal`. The `rdfs:label` of a gap result is the wording the person sees ("New to you", not "Missing").
- **Dates** are `xsd:date`. When a source gives only a month or a year, the date is filled by a fixed rule and its precision is recorded beside it: start dates take the first day, end dates the last. "Acme, 2019 to 2021" is 2019-01-01 to 2021-12-31 at `DatePrecision_Year`.
- **Names** use `rdfs:label`; money is an amount on a component plus an ISO 4217 `cos:currency` on its package.
- **Derived, never asserted:** `workedAt`, `hasSkill`, `requiresSkill` (property chains) and `holdsPosition`, `hasGoal`, `hasSkillProficiency` (inverses).

## Competency questions

Each query documents its parameters (`?person`, sometimes `?role`, `?opportunity`, `?target`, `?asOf`) in its header; bind them when you run it.

| # | Question | Query |
|---|---|---|
| 01 | What is my career timeline? | [cq01](../queries/cq01-career-timeline.rq) |
| 02 | What can I do, how well, and do I want to keep doing it? | [cq02](../queries/cq02-skills-inventory.rq) |
| 03 | What stands between me and a target role? | [cq03](../queries/cq03-skill-gap-for-role.rq) |
| 04 | Where does my job search stand? | [cq04](../queries/cq04-application-pipeline.rq) |
| 05 | How do my live offers compare with what I earn now? | [cq05](../queries/cq05-compensation-comparison.rq) |
| 06 | How has my pay grown? | [cq06](../queries/cq06-compensation-history.rq) |
| 07 | What proof do I have for what this opportunity asks for? | [cq07](../queries/cq07-evidence-for-opportunity.rq) |
| 08 | Which open opportunities fit me best? | [cq08](../queries/cq08-opportunity-fit.rq) |
| 09 | What am I working toward, and is anything moving it? | [cq09](../queries/cq09-goals-overview.rq) |
| 10 | What should I do next? | [cq10](../queries/cq10-next-actions.rq) |
| 11 | Which credentials lapse soon? | [cq11](../queries/cq11-expiring-credentials.rq) |
| 12 | Who am I losing touch with? | [cq12](../queries/cq12-stale-contacts.rq) |
| 13 | Who do I know at organizations with openings I have not applied to? | [cq13](../queries/cq13-referral-paths.rq) |
| 14 | Am I acting on the feedback I have been given? | [cq14](../queries/cq14-feedback-to-action.rq) |
| 15 | Which facts are still unreviewed, and which does this resume rely on? | [cq15](../queries/cq15-unreviewed-facts.rq) |
| 16 | What did this source contribute, field by field? | [cq16](../queries/cq16-source-contribution.rq) |
| 17 | Which gates does this target have, and do I pass them? | [cq17](../queries/cq17-eligibility-gates.rq) |
| 18 | Which core requirements have no evidence? | [cq18](../queries/cq18-core-without-evidence.rq) |
| 19 | Which skills do most of my target postings ask for? | [cq19](../queries/cq19-composite-target.rq) |
| 20 | Which records does this resume line rest on? | [cq20](../queries/cq20-resume-line-basis.rq) |
| 21 | Which questions are waiting for me, and what do they affect? | [cq21](../queries/cq21-open-questions.rq) |
| 22 | Which of my achievements would not survive an interviewer's questions? | [cq22](../queries/cq22-achievements-not-interview-ready.rq) |
| 23 | Where does my timeline overlap or leave a gap? | [cq23](../queries/cq23-timeline-problems.rq) |
| 24 | What is my story for this target? | [cq24](../queries/cq24-story-for-target.rq) |
| 25 | What scope have I held in each role? | [cq25](../queries/cq25-scope-held.rq) |
| 26 | Which of my skills might bridge a skill I lack? | [cq26](../queries/cq26-bridge-candidates.rq) |
| 27 | What did my latest gap assessment for this target conclude? | [cq27](../queries/cq27-latest-gap-assessment.rq) |

## Validating

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
```

```bash
.venv/bin/python tests/validate.py --show
```

The script checks six things: every file parses; every term is labelled, documented, declared before use and exercised by the sample; the OWL 2 RL closure of ontology plus sample data is consistent and yields the promised derived facts; the sample data conforms to the shapes with exactly the warning planted in it, while the invalid sample fails in exactly the planted ways; each competency question returns its expected answer; and the frozen 0.1 sample, migrated, conforms to 0.2 and still gives its 0.1 answers. `--show` prints the result tables.

To validate your own data, run SHACL over the union of your data, `careeros.ttl` and `careeros-vocab.ttl`, with inference off and the SHACL-SPARQL constraints enabled (pyshacl does this by default).

## Migrating a 0.1 graph

```bash
.venv/bin/python tools/migrate_0_1_to_0_2.py my-career-0.1.ttl my-career-0.2.ttl
```

It marks the career owner, names the blank nodes 0.2 needs named, links every record to one source of type `Legacy`, and adds an unreviewed claim for each checkable value of the owner's positions and credentials. Nothing is removed or changed, and running it on its own output changes nothing. Keep a copy of the input first: the output is re-serialized, so comments are lost.

## Minimal example

```turtle
@prefix cos: <https://careeros.example/ontology#> .
@prefix ex:  <https://example.org/me#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

ex:me   a cos:Person ;       rdfs:label "Ada Example" ; cos:isCareerOwner true .
ex:acme a cos:Organization ; rdfs:label "Acme" .
ex:sql  a cos:Skill ;        rdfs:label "SQL" .

ex:resume a cos:Source ; cos:sourceType cos:SourceType_Resume ;
    cos:retrievedOn "2026-11-20"^^xsd:date ; cos:savedCopy "sources/resume.pdf" .

ex:job a cos:Position ;
    cos:heldBy ex:me ; cos:atOrganization ex:acme ;
    cos:startDate "2024-02-01"^^xsd:date ; cos:startDatePrecision cos:DatePrecision_Month ;
    cos:derivedFrom ex:resume .

ex:claim-job-start a cos:Claim ;
    cos:claimAbout ex:job ; cos:claimProperty cos:startDate ;
    cos:claimedValue "2024-02-01"^^xsd:date ; cos:quotedText "Feb 2024" ;
    cos:derivedFrom ex:resume ;
    cos:claimOrigin cos:ClaimOrigin_OwnDocument ; cos:reviewState cos:ReviewState_Confirmed .

ex:claim-job-org a cos:Claim ;
    cos:claimAbout ex:job ; cos:claimProperty cos:atOrganization ;
    cos:claimedResource ex:acme ; cos:derivedFrom ex:resume ;
    cos:claimOrigin cos:ClaimOrigin_OwnDocument ; cos:reviewState cos:ReviewState_Unreviewed .

ex:sql-level a cos:SkillProficiency ;
    cos:proficiencyOf ex:me ; cos:ofSkill ex:sql ;
    cos:atLevel cos:ProficiencyLevel_Competent ;
    cos:assessedOn "2026-11-01"^^xsd:date ; cos:derivedFrom ex:resume .
```

## What changed in 0.2

Eleven additive changes for the CareerOS skill suite, one section each in `careeros.ttl`:

| # | Change | Main terms |
|---|---|---|
| 1 | Sources and claims | `Source`, `derivedFrom`, `Claim`, `reviewState`, `claimOrigin` |
| 2 | Open questions | `OpenQuestion`, `questionStatus`, `affects` |
| 3 | Date precision | `startDatePrecision`, `endDatePrecision`, `issuedOnPrecision`, `occurredOnPrecision` |
| 4 | Contact and screening | `isCareerOwner`, `phone`, `headline`, `ScreeningProfile`, `WorkAuthorization`, `SecurityClearance`, `statedPayRange` |
| 5 | Direction and story | `TransitionProfile`, `transitionType`, `ApprovedStatement` |
| 6 | Position detail | `officialJobTitle`, `employerOfRecord`, `teamSize`, `directReports`, `budgetOwned`, `leavingReason` |
| 7 | Skills as used and as named | `usedSkill`, `relatedSkill`, `AssessmentSource_Assistant` |
| 8 | Richer achievements | `Metric`, `ownRole`, `situation`, `actionTaken`, `outcome`, `ownWords`, `isConfidential` |
| 9 | Posting capture and requirements | `Requirement`, `ExperienceRequirement`, `QualificationRequirement`, `EligibilityRequirement`, `requirementTier`, `requisitionId`, `postedBy` |
| 10 | Gap assessment | `GapAssessment`, `GapItem`, `gapResult`, `routeRecommendation`, `bridgeStatement` |
| 11 | Generated documents | `tailoredFor`, `checkStatus`, `ResumeLine`, `restsOn`, `isReframed` |

Three 0.1 axioms change, without renaming or removing anything: `SkillRequirement` is also a `Requirement`, `importance` applies to any `Requirement`, and the disjointness lists include the new classes.

Five validation rules change:

- **Tighter:** every record about a person names a source, and each checkable value of the career owner's positions, credentials and metrics has a claim with that value that the person has not rejected.
- **Tighter:** requirements, pay components, path steps, metrics, gap items, resume lines, claims and questions have names, not blank nodes.
- **Looser:** a skill requirement needs no level, because postings often state none.
- **Looser:** a claimed skill needs no level, because a resume's skills list states none.
- **Looser:** a position with no start date is a warning, not a violation.

The looser rules would have made such records vanish from four queries (CQ01, CQ02, CQ03, CQ08); those were rewritten, and the sample has one record of each kind with its own check.

## Design notes and limits

- **The base IRI is a placeholder.** `https://careeros.example/ontology#` uses the reserved `.example` domain. Replace it with a domain you control before publishing data.
- **OWL says what things mean; SHACL says what is valid.** A functional property with two values makes a reasoner conclude the two values are the same thing, not raise an error. Cardinalities, required fields and ranges are enforced by the shapes.
- **Claims name properties.** `cos:claimProperty` takes a property IRI such as `cos:startDate` as its value. OWL 2 allows this (punning); a strict DL tool may warn about it.
- **Some rules are SHACL-SPARQL.** The claim rule, the date fill rule, the three-gap limit and the transferable-result rule are SPARQL constraints. Validators that implement only SHACL Core skip them.
- **Dates are `xsd:date`**, which is outside the OWL 2 DL datatype map. RL reasoners, SPARQL and SHACL handle it; strict DL reasoners such as HermiT reject it.
- **Gap and overlap checks are approximate.** CQ23 counts days with 31-day months: a screen for gaps longer than about two months, not exact arithmetic.
- **Compensation totals assume one currency per comparison** and treat equity at its annualized grant value. There is no currency conversion.
- **Opportunity fit (CQ08) counts required skills only.** It ignores preferences, compensation, qualifications and gates (see CQ17); treat it as a screen, not a score.
- **Scope is one person's view.** Contacts have positions but not goals or private notes of their own; the model is not a multi-tenant HR system.
- **Industries have no predefined values.** Add your own, or map to NAICS / ISIC codes.

## Extending

- Add values to an open vocabulary (job functions, skill categories, work values, source types, reasons for leaving, document formats) in your own data, typed with the vocabulary class.
- Link skills to ESCO with `skos:exactMatch` to import its hierarchy and labels.
- Add a new kind of record by subclassing an existing class and adding a sub-property of `cos:concernsPerson`; add it to `cosh:SourcedRecordShape`'s targets, then add a shape and a competency question that needs it.
