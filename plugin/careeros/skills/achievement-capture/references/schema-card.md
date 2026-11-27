# Records achievement-capture may write

Field: type. `id` = a record id; `cos:Class_Value` = a controlled value. * = required.

**Achievement**: achievedBy*: id of Person; actionTaken: string; confirmableBy: id of Person; currency: string; demonstratesSkill: id of Skill; derivedFrom: id of Source; description: string; duringPosition: id of Position; groupSize: integer; hasMetric: id of Metric; impactStatement: string; isConfidential: boolean; label*: text; notes: string; occurredOn: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; outcome: string; ownRole: cos:ContributionRole_…; ownWords: string; regarding: id; situation: string; url: anyURI; withinProject: id of Project

**Award**: achievedBy*: id of Person; actionTaken: string; confirmableBy: id of Person; currency: string; demonstratesSkill: id of Skill; derivedFrom: id of Source; description: string; duringPosition: id of Position; groupSize: integer; hasMetric: id of Metric; impactStatement: string; isConfidential: boolean; label*: text; notes: string; occurredOn: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; outcome: string; ownRole: cos:ContributionRole_…; ownWords: string; regarding: id; situation: string; url: anyURI; withinProject: id of Project

**Metric**: baselineValue: decimal; currency: string; derivedFrom: id of Source; description: string; disclosableForm: string; endDate: date; endDatePrecision: cos:DatePrecision_…; isConfidential: boolean; isEstimate: boolean; label: text; measures*: string; notes: string; originalPhrase: string; regarding: id; resultValue*: decimal; startDate: date; startDatePrecision: cos:DatePrecision_…; unit*: string; url: anyURI

**Person**: currency: string; derivedFrom: id of Source; description: string; email: string; headline: string; isCareerOwner: boolean; isConfidential: boolean; label*: text; locatedIn: id of Location; notes: string; originalPhrase: string; phone: string; regarding: id; summary: string; url: anyURI

**Skill**: broaderSkill: id of Skill; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; regarding: id; relatedSkill: id of Skill; skillCategory: cos:SkillCategory_…; url: anyURI

**Artifact**: artifactType: cos:ArtifactType_…; createdBy*: id of Person; currency: string; demonstratesSkill: id of Skill; derivedFrom: id of Source; description: string; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; regarding: id; url: anyURI; version: string

**CareerDocument**: artifactType: cos:ArtifactType_…; checkStatus: cos:CheckStatus_…; createdBy*: id of Person; currency: string; demonstratesSkill: id of Skill; derivedFrom: id of Source; description: string; documentFormat: cos:DocumentFormat_…; generatedOn: date; hasLine: id of ResumeLine; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; regarding: id; tailoredFor: id; url: anyURI; version: string

**WorkProduct**: artifactType: cos:ArtifactType_…; createdBy*: id of Person; currency: string; demonstratesSkill: id of Skill; derivedFrom: id of Source; description: string; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; regarding: id; url: anyURI; version: string

**Project**: contributor*: id of Person; currency: string; demonstratesSkill: id of Skill; derivedFrom: id of Source; description: string; duringPosition: id of Position; endDate: date; endDatePrecision: cos:DatePrecision_…; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; regarding: id; startDate: date; startDatePrecision: cos:DatePrecision_…; url: anyURI

**Source**: contentHash: string; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; notes: string; originalPhrase: string; regarding: id; retrievedOn*: date; savedCopy: string; sourceType*: cos:SourceType_…; url: anyURI

**Claim**: claimAbout*: id; claimOrigin*: cos:ClaimOrigin_…; claimProperty*: id; claimedResource: id; claimedValue: literal; confirmedOn: date; currency: string; derivedFrom*: id of Source; description: string; isConfidential: boolean; label: text; locator: string; notes: string; originalPhrase: string; quotedText: string; regarding: id; reviewState*: cos:ReviewState_…; url: anyURI

**OpenQuestion**: aboutClaim: id of Claim; affects: id; answerText: string; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; notes: string; occurredOn*: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; questionOf*: id of Person; questionStatus*: cos:QuestionStatus_…; questionText*: string; regarding: id; url: anyURI

**Relationship**: contactCadenceDays: integer; currency: string; derivedFrom: id of Source; description: string; endDate: date; endDatePrecision: cos:DatePrecision_…; isConfidential: boolean; label: text; notes: string; originalPhrase: string; regarding: id; relationshipOf*: id of Person; relationshipType*: cos:RelationshipType_…; startDate: date; startDatePrecision: cos:DatePrecision_…; strength: integer; url: anyURI; withPerson*: id of Person

**SkillProficiency**: assessedOn: date; assessmentSource: cos:AssessmentSource_…; atLevel: cos:ProficiencyLevel_…; currency: string; derivedFrom: id of Source; description: string; evidencedBy: id; interestLevel: integer; isConfidential: boolean; label: text; lastUsedOn: date; notes: string; ofSkill*: id of Skill; originalPhrase: string; proficiencyOf*: id of Person; regarding: id; url: anyURI; yearsOfExperience: decimal

