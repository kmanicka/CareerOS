# Records profile-builder may write

Field: type. `id` = a record id; `cos:Class_Value` = a controlled value. * = required.

**Person**: currency: string; derivedFrom: id of Source; description: string; email: string; headline: string; isCareerOwner: boolean; isConfidential: boolean; label*: text; locatedIn: id of Location; notes: string; originalPhrase: string; phone: string; regarding: id; summary: string; url: anyURI

**Organization**: currency: string; derivedFrom: id of Source; description: string; email: string; inIndustry: cos:Industry_…; isConfidential: boolean; label*: text; locatedIn: id of Location; notes: string; organizationType: cos:OrganizationType_…; originalPhrase: string; regarding: id; url: anyURI

**Location**: city: string; countryCode: string; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; regarding: id; url: anyURI

**Role**: careerTrack: cos:CareerTrack_…; currency: string; derivedFrom: id of Source; description: string; hasRequirement: id of Requirement; hasSkillRequirement: id of SkillRequirement; isConfidential: boolean; jobFunction: cos:JobFunction_…; label*: text; notes: string; originalPhrase: string; progressesTo: id of Role; regarding: id; requiresQualification: id of Qualification; seniorityLevel: cos:SeniorityLevel_…; url: anyURI

**Position**: atOrganization*: id of Organization; budgetOwned: decimal; currency: string; derivedFrom: id of Source; description: string; directReports: integer; employerOfRecord: id of Organization; employmentType: cos:EmploymentType_…; endDate: date; endDatePrecision: cos:DatePrecision_…; gradeLevel: string; hasCompensation: id of CompensationPackage; hasMetric: id of Metric; heldBy*: id of Person; inRole: id of Role; isConfidential: boolean; jobTitle: string; label: text; leavingNote: string; leavingReason: cos:ReasonForLeaving_…; locatedIn: id of Location; managerTitle: string; notes: string; officialJobTitle: string; originalPhrase: string; regarding: id; reportsTo: id of Person; responsibility: string; scaleServed: string; startDate: date; startDatePrecision: cos:DatePrecision_…; teamSize: integer; url: anyURI; usedSkill: id of Skill; workArrangement: cos:WorkArrangement_…

**CareerBreak**: currency: string; derivedFrom: id of Source; description: string; endDate: date; endDatePrecision: cos:DatePrecision_…; eventFor*: id of Person; fromPosition: id of Position; isConfidential: boolean; label: text; notes: string; occurredOn: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; regarding: id; startDate: date; startDatePrecision: cos:DatePrecision_…; toPosition: id of Position; url: anyURI

**CareerEvent**: currency: string; derivedFrom: id of Source; description: string; endDate: date; endDatePrecision: cos:DatePrecision_…; eventFor*: id of Person; fromPosition: id of Position; isConfidential: boolean; label: text; notes: string; occurredOn: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; regarding: id; startDate: date; startDatePrecision: cos:DatePrecision_…; toPosition: id of Position; url: anyURI

**JobChange**: currency: string; derivedFrom: id of Source; description: string; endDate: date; endDatePrecision: cos:DatePrecision_…; eventFor*: id of Person; fromPosition: id of Position; isConfidential: boolean; label: text; notes: string; occurredOn*: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; regarding: id; startDate: date; startDatePrecision: cos:DatePrecision_…; toPosition*: id of Position; url: anyURI

**LateralMove**: currency: string; derivedFrom: id of Source; description: string; endDate: date; endDatePrecision: cos:DatePrecision_…; eventFor*: id of Person; fromPosition: id of Position; isConfidential: boolean; label: text; notes: string; occurredOn*: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; regarding: id; startDate: date; startDatePrecision: cos:DatePrecision_…; toPosition*: id of Position; url: anyURI

**Promotion**: currency: string; derivedFrom: id of Source; description: string; endDate: date; endDatePrecision: cos:DatePrecision_…; eventFor*: id of Person; fromPosition: id of Position; isConfidential: boolean; label: text; notes: string; occurredOn*: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; regarding: id; startDate: date; startDatePrecision: cos:DatePrecision_…; toPosition*: id of Position; url: anyURI

**Separation**: currency: string; derivedFrom: id of Source; description: string; endDate: date; endDatePrecision: cos:DatePrecision_…; eventFor*: id of Person; fromPosition: id of Position; isConfidential: boolean; label: text; notes: string; occurredOn: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; regarding: id; startDate: date; startDatePrecision: cos:DatePrecision_…; toPosition: id of Position; url: anyURI

**Project**: contributor*: id of Person; currency: string; demonstratesSkill: id of Skill; derivedFrom: id of Source; description: string; duringPosition: id of Position; endDate: date; endDatePrecision: cos:DatePrecision_…; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; regarding: id; startDate: date; startDatePrecision: cos:DatePrecision_…; url: anyURI

**Skill**: broaderSkill: id of Skill; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; regarding: id; relatedSkill: id of Skill; skillCategory: cos:SkillCategory_…; url: anyURI

**SkillProficiency**: assessedOn: date; assessmentSource: cos:AssessmentSource_…; atLevel: cos:ProficiencyLevel_…; currency: string; derivedFrom: id of Source; description: string; evidencedBy: id; interestLevel: integer; isConfidential: boolean; label: text; lastUsedOn: date; notes: string; ofSkill*: id of Skill; originalPhrase: string; proficiencyOf*: id of Person; regarding: id; url: anyURI; yearsOfExperience: decimal

**AcademicDegree**: certifiesSkill: id of Skill; currency: string; derivedFrom: id of Source; description: string; fieldOfStudy: string; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; providedBy: id of Organization; regarding: id; url: anyURI

**Certification**: certifiesSkill: id of Skill; currency: string; derivedFrom: id of Source; description: string; fieldOfStudy: string; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; providedBy: id of Organization; regarding: id; url: anyURI

**License**: certifiesSkill: id of Skill; currency: string; derivedFrom: id of Source; description: string; fieldOfStudy: string; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; providedBy: id of Organization; regarding: id; url: anyURI

**Qualification**: certifiesSkill: id of Skill; currency: string; derivedFrom: id of Source; description: string; fieldOfStudy: string; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; providedBy: id of Organization; regarding: id; url: anyURI

**SecurityClearance**: certifiesSkill: id of Skill; currency: string; derivedFrom: id of Source; description: string; fieldOfStudy: string; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; providedBy: id of Organization; regarding: id; url: anyURI

**Credential**: awardedTo*: id of Person; credentialId: string; currency: string; derivedFrom: id of Source; description: string; earnedThrough: id of LearningActivity; expiresOn: date; isConfidential: boolean; issuedBy: id of Organization; issuedOn: date; issuedOnPrecision: cos:DatePrecision_…; label: text; notes: string; ofQualification*: id of Qualification; originalPhrase: string; regarding: id; url: anyURI

**LearningActivity**: advancesGoal: id of Goal; cost: decimal; currency: string; derivedFrom: id of Source; description: string; developsSkill: id of Skill; effortHours: decimal; endDate: date; endDatePrecision: cos:DatePrecision_…; isConfidential: boolean; label*: text; learningFormat: cos:LearningFormat_…; notes: string; originalPhrase: string; progressStatus*: cos:ProgressStatus_…; providedBy: id of Organization; regarding: id; startDate: date; startDatePrecision: cos:DatePrecision_…; towardQualification: id of Qualification; undertakenBy*: id of Person; url: anyURI

**Achievement**: achievedBy*: id of Person; actionTaken: string; confirmableBy: id of Person; currency: string; demonstratesSkill: id of Skill; derivedFrom: id of Source; description: string; duringPosition: id of Position; groupSize: integer; hasMetric: id of Metric; impactStatement: string; isConfidential: boolean; label*: text; notes: string; occurredOn: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; outcome: string; ownRole: cos:ContributionRole_…; ownWords: string; regarding: id; situation: string; url: anyURI; withinProject: id of Project

**Award**: achievedBy*: id of Person; actionTaken: string; confirmableBy: id of Person; currency: string; demonstratesSkill: id of Skill; derivedFrom: id of Source; description: string; duringPosition: id of Position; groupSize: integer; hasMetric: id of Metric; impactStatement: string; isConfidential: boolean; label*: text; notes: string; occurredOn: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; outcome: string; ownRole: cos:ContributionRole_…; ownWords: string; regarding: id; situation: string; url: anyURI; withinProject: id of Project

**Metric**: baselineValue: decimal; currency: string; derivedFrom: id of Source; description: string; disclosableForm: string; endDate: date; endDatePrecision: cos:DatePrecision_…; isConfidential: boolean; isEstimate: boolean; label: text; measures*: string; notes: string; originalPhrase: string; regarding: id; resultValue*: decimal; startDate: date; startDatePrecision: cos:DatePrecision_…; unit*: string; url: anyURI

**Artifact**: artifactType: cos:ArtifactType_…; createdBy*: id of Person; currency: string; demonstratesSkill: id of Skill; derivedFrom: id of Source; description: string; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; regarding: id; url: anyURI; version: string

**CareerDocument**: artifactType: cos:ArtifactType_…; checkStatus: cos:CheckStatus_…; createdBy*: id of Person; currency: string; demonstratesSkill: id of Skill; derivedFrom: id of Source; description: string; documentFormat: cos:DocumentFormat_…; generatedOn: date; hasLine: id of ResumeLine; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; regarding: id; tailoredFor: id; url: anyURI; version: string

**WorkProduct**: artifactType: cos:ArtifactType_…; createdBy*: id of Person; currency: string; demonstratesSkill: id of Skill; derivedFrom: id of Source; description: string; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; regarding: id; url: anyURI; version: string

**Source**: contentHash: string; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; notes: string; originalPhrase: string; regarding: id; retrievedOn*: date; savedCopy: string; sourceType*: cos:SourceType_…; url: anyURI

**Claim**: claimAbout*: id; claimOrigin*: cos:ClaimOrigin_…; claimProperty*: id; claimedResource: id; claimedValue: literal; confirmedOn: date; currency: string; derivedFrom*: id of Source; description: string; isConfidential: boolean; label: text; locator: string; notes: string; originalPhrase: string; quotedText: string; regarding: id; reviewState*: cos:ReviewState_…; url: anyURI

**OpenQuestion**: aboutClaim: id of Claim; affects: id; answerText: string; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; notes: string; occurredOn*: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; questionOf*: id of Person; questionStatus*: cos:QuestionStatus_…; questionText*: string; regarding: id; url: anyURI

**Feedback**: currency: string; derivedFrom: id of Source; description*: string; duringPosition: id of Position; feedbackFor*: id of Person; feedbackType: cos:FeedbackType_…; givenBy: id of Person; isConfidential: boolean; label: text; notes: string; occurredOn: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; partOfReview: id of PerformanceReview; regarding: id; url: anyURI

**Recommendation**: currency: string; derivedFrom: id of Source; description*: string; duringPosition: id of Position; feedbackFor*: id of Person; feedbackType: cos:FeedbackType_…; givenBy: id of Person; isConfidential: boolean; label: text; notes: string; occurredOn: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; partOfReview: id of PerformanceReview; regarding: id; url: anyURI

**PerformanceReview**: currency: string; derivedFrom: id of Source; description: string; duringPosition: id of Position; isConfidential: boolean; label: text; notes: string; originalPhrase: string; ratingLabel: string; ratingScore: decimal; regarding: id; reviewOf*: id of Person; reviewedBy: id of Person; url: anyURI

**CompensationPackage**: currency*: string; derivedFrom*: id of Source; description: string; effectiveFrom: date; hasComponent*: id of CompensationComponent; isConfidential: boolean; label: text; notes: string; originalPhrase: string; regarding: id; url: anyURI

**BaseSalary**: amount: decimal; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; maxAmount: decimal; minAmount: decimal; notes: string; originalPhrase: string; payPeriod*: cos:PayPeriod_…; regarding: id; url: anyURI

**Benefit**: amount: decimal; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; maxAmount: decimal; minAmount: decimal; notes: string; originalPhrase: string; payPeriod*: cos:PayPeriod_…; regarding: id; url: anyURI

**CompensationComponent**: amount: decimal; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; maxAmount: decimal; minAmount: decimal; notes: string; originalPhrase: string; payPeriod*: cos:PayPeriod_…; regarding: id; url: anyURI

**EquityGrant**: amount: decimal; currency: string; derivedFrom: id of Source; description: string; grantValue: decimal; isConfidential: boolean; label: text; maxAmount: decimal; minAmount: decimal; notes: string; originalPhrase: string; payPeriod*: cos:PayPeriod_…; regarding: id; url: anyURI; vestingMonths: integer

**SigningBonus**: amount: decimal; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; maxAmount: decimal; minAmount: decimal; notes: string; originalPhrase: string; payPeriod*: cos:PayPeriod_…; regarding: id; url: anyURI

**VariablePay**: amount: decimal; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; maxAmount: decimal; minAmount: decimal; notes: string; originalPhrase: string; payPeriod*: cos:PayPeriod_…; regarding: id; url: anyURI

**Relationship**: contactCadenceDays: integer; currency: string; derivedFrom: id of Source; description: string; endDate: date; endDatePrecision: cos:DatePrecision_…; isConfidential: boolean; label: text; notes: string; originalPhrase: string; regarding: id; relationshipOf*: id of Person; relationshipType*: cos:RelationshipType_…; startDate: date; startDatePrecision: cos:DatePrecision_…; strength: integer; url: anyURI; withPerson*: id of Person

