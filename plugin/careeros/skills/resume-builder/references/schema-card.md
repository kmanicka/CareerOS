# Records resume-builder may write

Field: type. `id` = a record id; `cos:Class_Value` = a controlled value. * = required.

**CareerDocument**: artifactType: cos:ArtifactType_…; checkStatus: cos:CheckStatus_…; createdBy*: id of Person; currency: string; demonstratesSkill: id of Skill; derivedFrom: id of Source; description: string; documentFormat: cos:DocumentFormat_…; generatedOn: date; hasLine: id of ResumeLine; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; regarding: id; tailoredFor: id; url: anyURI; version: string

**ResumeLine**: currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; isReframed: boolean; label: text; lineOrder*: integer; lineText*: string; notes: string; originalPhrase: string; regarding: id; restsOn*: id; url: anyURI

**ApprovedStatement**: approvedOn: date; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; notes: string; originalPhrase: string; regarding: id; statementKind*: cos:StatementKind_…; statementOf*: id of Person; statementText*: string; url: anyURI

**Claim**: claimAbout*: id; claimOrigin*: cos:ClaimOrigin_…; claimProperty*: id; claimedResource: id; claimedValue: literal; confirmedOn: date; currency: string; derivedFrom*: id of Source; description: string; isConfidential: boolean; label: text; locator: string; notes: string; originalPhrase: string; quotedText: string; regarding: id; reviewState*: cos:ReviewState_…; url: anyURI

**Person**: currency: string; derivedFrom: id of Source; description: string; email: string; headline: string; isCareerOwner: boolean; isConfidential: boolean; label*: text; locatedIn: id of Location; notes: string; originalPhrase: string; phone: string; regarding: id; summary: string; url: anyURI

**Source**: contentHash: string; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; notes: string; originalPhrase: string; regarding: id; retrievedOn*: date; savedCopy: string; sourceType*: cos:SourceType_…; url: anyURI

**OpenQuestion**: aboutClaim: id of Claim; affects: id; answerText: string; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; notes: string; occurredOn*: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; questionOf*: id of Person; questionStatus*: cos:QuestionStatus_…; questionText*: string; regarding: id; url: anyURI

**Application**: applicationStatus*: cos:ApplicationStatus_…; closedOn: date; currency: string; derivedFrom: id of Source; description: string; forOpportunity*: id of Opportunity; isConfidential: boolean; label: text; notes: string; originalPhrase: string; outcomeNote: string; referredBy: id of Person; regarding: id; submittedBy*: id of Person; submittedOn: date; url: anyURI; usedDocument: id of CareerDocument

