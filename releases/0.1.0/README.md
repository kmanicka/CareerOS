# CareerOS Ontology

A formal model of one person's career: where they have been, what they can do, where they want to go, how they are getting there, and who is helping. It is written in OWL 2 (Turtle), validated with SHACL, and proven against 14 competency questions in SPARQL.

Version 0.1.0 · 85 classes · 104 object properties · 63 datatype properties · 165 controlled values

## Files

| File | What it is |
|---|---|
| [ontology/careeros.ttl](ontology/careeros.ttl) | Core schema: classes, properties, axioms |
| [ontology/careeros-vocab.ttl](ontology/careeros-vocab.ttl) | Controlled vocabularies: proficiency and seniority scales, statuses, types |
| [ontology/careeros-shapes.ttl](ontology/careeros-shapes.ttl) | SHACL shapes: what a valid record looks like |
| [ontology/careeros-align.ttl](ontology/careeros-align.ttl) | Optional mappings to schema.org, ESCO, FOAF and W3C ORG |
| [examples/sample-career.ttl](examples/sample-career.ttl) | A complete fictional career graph (Jordan Rivera, Senior PM) |
| [queries/](queries/) | 14 competency questions as SPARQL |
| [tests/validate.py](tests/validate.py) | End-to-end checks; [tests/invalid-sample.ttl](tests/invalid-sample.ttl) holds deliberately bad data |

## The model at a glance

Everything hangs off `Person`. Ten modules:

| Module | Main classes | Answers |
|---|---|---|
| Agents and context | `Person`, `Organization`, `Location` | Who and where |
| Work history | `Role`, `Position`, `Project`, `CareerEvent` | Where have I been? |
| Skills | `Skill`, `SkillProficiency`, `SkillRequirement` | What can I do, and what is asked for? |
| Qualifications and learning | `Qualification`, `Credential`, `LearningActivity` | What have I earned, what am I learning? |
| Evidence | `Achievement`, `Award`, `Artifact` | What can I show for it? |
| Direction | `CareerVision`, `Goal`, `Milestone`, `ActionItem`, `CareerPath`, `PreferenceProfile` | Where am I going, and what is next? |
| Job search | `Opportunity`, `Application`, `Interview`, `Offer` | What am I pursuing? |
| Compensation | `CompensationPackage`, `CompensationComponent`, `SalaryBenchmark` | What am I paid, and what is on offer? |
| Network | `Relationship`, `Interaction` | Who helps, and am I keeping in touch? |
| Feedback and reflection | `Feedback`, `PerformanceReview`, `Reflection` | What am I told, and what do I notice? |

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
        LearningActivity -- developsSkill --> Skill
    end
    subgraph Direction
        Goal -- supportsVision --> CareerVision
        ActionItem -- advancesGoal --> Goal
    end
    subgraph Search
        Application -- forOpportunity --> Opportunity
        Interview -- partOfApplication --> Application
        Offer -- resultsFrom --> Application
    end
    subgraph Network
        Relationship -- withPerson --> Contact((Person))
        Interaction -- involves --> Contact
    end

    Position -- heldBy --> Person
    SkillProficiency -- proficiencyOf --> Person
    Goal -- goalOf --> Person
    Application -- submittedBy --> Person
    Relationship -- relationshipOf --> Person

    Role -- hasSkillRequirement --> SkillRequirement
    Opportunity -- hasSkillRequirement --> SkillRequirement
    Opportunity -- forRole --> Role
    Opportunity -- atOrganization --> Organization
    Goal -- targetsRole --> Role
    Goal -- targetsSkill --> Skill
    Offer -- ledToPosition --> Position
    Offer -- hasCompensation --> CompensationPackage
    Position -- hasCompensation --> CompensationPackage
    Contact -- holds a Position at --> Organization
```

The two joins that make the model useful:

- **Skill gap** — `SkillProficiency` and `SkillRequirement` share a parent (`SkillStatement`) and a ranked level scale, so what a person has can be compared level-for-level with what a role or opening requires.
- **Network × search** — contacts are `Person`s with their own `Position`s, so "who do I know at a company with an opening" is a plain graph join.

## Conventions

- **Record → person.** Every record points to its owner (`heldBy`, `goalOf`, `achievedBy`, …). All such properties are sub-properties of `cos:concernsPerson`, so with RDFS inference "everything about this person" is one pattern.
- **Whole → part for value objects.** Skill requirements, compensation components and path steps hang off their parent via `has…` and are usually written inline as blank nodes.
- **N-ary facts are classes.** `Position` is person × organization × role × time; `SkillProficiency` is person × skill × level. A promotion starts a new `Position`.
- **Type versus instance.** `Role` is the archetype ("Senior Product Manager"), `Position` the tenure. `Qualification` is the kind ("MBA"), `Credential` the person's copy of it.
- **Enumerations are individuals** named `<Class>_<Value>`, e.g. `cos:ProficiencyLevel_Expert`. Ordered scales carry `cos:rank`; statuses carry `cos:isTerminal`.
- **Names** use `rdfs:label`; dates are `xsd:date`; money is an amount on a component plus an ISO 4217 `cos:currency` on its package.
- **Derived, never asserted:** `workedAt`, `hasSkill`, `requiresSkill` (property chains) and `holdsPosition`, `hasGoal`, `hasSkillProficiency` (inverses).

## Competency questions

Each query documents its parameters (`?person`, sometimes `?role`, `?opportunity`, `?asOf`) in its header; bind them when you run it.

| # | Question | Query |
|---|---|---|
| 01 | What is my career timeline? | [cq01](queries/cq01-career-timeline.rq) |
| 02 | What can I do, how well, and do I want to keep doing it? | [cq02](queries/cq02-skills-inventory.rq) |
| 03 | What stands between me and a target role? | [cq03](queries/cq03-skill-gap-for-role.rq) |
| 04 | Where does my job search stand? | [cq04](queries/cq04-application-pipeline.rq) |
| 05 | How do my live offers compare with what I earn now? | [cq05](queries/cq05-compensation-comparison.rq) |
| 06 | How has my pay grown? | [cq06](queries/cq06-compensation-history.rq) |
| 07 | What proof do I have for what this opportunity asks for? | [cq07](queries/cq07-evidence-for-opportunity.rq) |
| 08 | Which open opportunities fit me best? | [cq08](queries/cq08-opportunity-fit.rq) |
| 09 | What am I working toward, and is anything moving it? | [cq09](queries/cq09-goals-overview.rq) |
| 10 | What should I do next? | [cq10](queries/cq10-next-actions.rq) |
| 11 | Which credentials lapse soon? | [cq11](queries/cq11-expiring-credentials.rq) |
| 12 | Who am I losing touch with? | [cq12](queries/cq12-stale-contacts.rq) |
| 13 | Who do I know at organizations with openings I have not applied to? | [cq13](queries/cq13-referral-paths.rq) |
| 14 | Am I acting on the feedback I have been given? | [cq14](queries/cq14-feedback-to-action.rq) |

## Validating

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
```

```bash
.venv/bin/python tests/validate.py --show
```

The script checks five things: every file parses; every term is labelled, documented and declared before use; the OWL 2 RL closure of ontology plus sample data is consistent and yields the promised derived facts; the sample data conforms to the shapes while the invalid sample fails in exactly the planted ways; and each competency question returns its expected answer. `--show` prints the result tables.

To validate your own data, run SHACL over the union of your data, `careeros.ttl` and `careeros-vocab.ttl`, with inference off.

## Minimal example

```turtle
@prefix cos: <https://careeros.example/ontology#> .
@prefix ex:  <https://example.org/me#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .

ex:me   a cos:Person ;       rdfs:label "Ada Example" .
ex:acme a cos:Organization ; rdfs:label "Acme" .
ex:sql  a cos:Skill ;        rdfs:label "SQL" .

ex:job a cos:Position ;
    cos:heldBy ex:me ; cos:atOrganization ex:acme ;
    cos:startDate "2024-02-01"^^xsd:date .

ex:sql-level a cos:SkillProficiency ;
    cos:proficiencyOf ex:me ; cos:ofSkill ex:sql ;
    cos:atLevel cos:ProficiencyLevel_Competent ;
    cos:assessedOn "2026-11-01"^^xsd:date .
```

## Design notes and limits

- **The base IRI is a placeholder.** `https://careeros.example/ontology#` uses the reserved `.example` domain. Replace it with a domain you control before publishing data.
- **OWL says what things mean; SHACL says what is valid.** A functional property with two values makes a reasoner conclude the two values are the same thing, not raise an error. Cardinalities, required fields and ranges are enforced by the shapes.
- **Dates are `xsd:date`**, which is outside the OWL 2 DL datatype map. RL reasoners, SPARQL and SHACL handle it; strict DL reasoners such as HermiT reject it. With dates mechanically lifted to `xsd:dateTime`, HermiT finds the ontology plus sample data consistent with no unsatisfiable classes.
- **Compensation totals assume one currency per comparison** and treat equity at its annualized grant value. There is no currency conversion.
- **Opportunity fit (CQ08) counts required skills only.** It ignores preferences, compensation and qualifications; treat it as a screen, not a score.
- **Scope is one person's view.** Contacts have positions but not goals or private notes of their own; the model is not a multi-tenant HR system.
- **Industries have no predefined values.** Add your own, or map to NAICS / ISIC codes.

## Extending

- Add values to an open vocabulary (job functions, skill categories, work values, relationship types) in your own data, typed with the vocabulary class.
- Link skills to ESCO with `skos:exactMatch` to import its hierarchy and labels.
- Add a new kind of record by subclassing an existing class and adding a sub-property of `cos:concernsPerson`; then add a shape and a competency question that needs it.
