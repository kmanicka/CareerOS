# Records career-home may write

Field: type. `id` = a record id; `cos:Class_Value` = a controlled value. * = required.

**Person**: currency: string; derivedFrom: id of Source; description: string; email: string; headline: string; isCareerOwner: boolean; isConfidential: boolean; label*: text; locatedIn: id of Location; notes: string; originalPhrase: string; phone: string; regarding: id; summary: string; url: anyURI

**TransitionProfile**: currency: string; derivedFrom: id of Source; description: string; incomeNeededBy: date; isConfidential: boolean; label: text; movingFrom: string; movingToward: string; notes: string; originalPhrase: string; regarding: id; retrainMonths: integer; transitionOf*: id of Person; transitionType*: cos:TransitionType_…; url: anyURI; weeklySearchHours: decimal; willingToStepDown: boolean

**ScreeningProfile**: currency: string; derivedFrom: id of Source; description: string; earliestStartDate: date; isConfidential: boolean; label: text; maxOnSiteDaysPerWeek: integer; maxTravelPercent: integer; notes: string; noticePeriodDays: integer; originalPhrase: string; regarding: id; screeningOf*: id of Person; url: anyURI

**WorkAuthorization**: authorizationOf*: id of Person; authorizedCountry*: string; authorizedToWork*: boolean; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; needsFutureSponsorship: boolean; needsSponsorship: boolean; notes: string; originalPhrase: string; regarding: id; url: anyURI; validUntil: date

**PreferenceProfile**: avoidsIndustry: cos:Industry_…; currency: string; derivedFrom: id of Source; description: string; disclosesCurrentPay: boolean; isConfidential: boolean; label: text; minimumTotalCompensation: decimal; notes: string; openToRelocation: boolean; originalPhrase: string; preferencesOf*: id of Person; prefersEmploymentType: cos:EmploymentType_…; prefersIndustry: cos:Industry_…; prefersLocation: id of Location; prefersWorkArrangement: cos:WorkArrangement_…; prioritizesValue: cos:WorkValue_…; regarding: id; statedPayRange: id of CompensationPackage; url: anyURI

**CompensationPackage**: currency*: string; derivedFrom*: id of Source; description: string; effectiveFrom: date; hasComponent*: id of CompensationComponent; isConfidential: boolean; label: text; notes: string; originalPhrase: string; regarding: id; url: anyURI

**BaseSalary**: amount: decimal; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; maxAmount: decimal; minAmount: decimal; notes: string; originalPhrase: string; payPeriod*: cos:PayPeriod_…; regarding: id; url: anyURI

**Benefit**: amount: decimal; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; maxAmount: decimal; minAmount: decimal; notes: string; originalPhrase: string; payPeriod*: cos:PayPeriod_…; regarding: id; url: anyURI

**CompensationComponent**: amount: decimal; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; maxAmount: decimal; minAmount: decimal; notes: string; originalPhrase: string; payPeriod*: cos:PayPeriod_…; regarding: id; url: anyURI

**EquityGrant**: amount: decimal; currency: string; derivedFrom: id of Source; description: string; grantValue: decimal; isConfidential: boolean; label: text; maxAmount: decimal; minAmount: decimal; notes: string; originalPhrase: string; payPeriod*: cos:PayPeriod_…; regarding: id; url: anyURI; vestingMonths: integer

**SigningBonus**: amount: decimal; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; maxAmount: decimal; minAmount: decimal; notes: string; originalPhrase: string; payPeriod*: cos:PayPeriod_…; regarding: id; url: anyURI

**VariablePay**: amount: decimal; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; maxAmount: decimal; minAmount: decimal; notes: string; originalPhrase: string; payPeriod*: cos:PayPeriod_…; regarding: id; url: anyURI

**CareerVision**: currency: string; derivedFrom: id of Source; description: string; horizonYears: integer; isConfidential: boolean; label: text; notes: string; originalPhrase: string; regarding: id; url: anyURI; visionOf*: id of Person; visionStatement*: string

**CompensationGoal**: completedOn: date; currency*: string; derivedFrom: id of Source; description: string; dueDate: date; goalOf*: id of Person; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; priority: cos:PriorityLevel_…; progressPercent: integer; progressStatus*: cos:ProgressStatus_…; regarding: id; subGoalOf: id of Goal; successCriterion: string; supportsVision: id of CareerVision; targetAmount*: decimal; url: anyURI

**Goal**: completedOn: date; currency: string; derivedFrom: id of Source; description: string; dueDate: date; goalOf*: id of Person; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; priority: cos:PriorityLevel_…; progressPercent: integer; progressStatus*: cos:ProgressStatus_…; regarding: id; subGoalOf: id of Goal; successCriterion: string; supportsVision: id of CareerVision; url: anyURI

**RoleGoal**: completedOn: date; currency: string; derivedFrom: id of Source; description: string; dueDate: date; goalOf*: id of Person; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; priority: cos:PriorityLevel_…; progressPercent: integer; progressStatus*: cos:ProgressStatus_…; regarding: id; subGoalOf: id of Goal; successCriterion: string; supportsVision: id of CareerVision; targetsRole*: id of Role; url: anyURI

**SkillGoal**: completedOn: date; currency: string; derivedFrom: id of Source; description: string; dueDate: date; goalOf*: id of Person; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; priority: cos:PriorityLevel_…; progressPercent: integer; progressStatus*: cos:ProgressStatus_…; regarding: id; subGoalOf: id of Goal; successCriterion: string; supportsVision: id of CareerVision; targetLevel*: cos:ProficiencyLevel_…; targetsSkill*: id of Skill; url: anyURI

**Milestone**: completedOn: date; currency: string; derivedFrom*: id of Source; description: string; dueDate: date; isConfidential: boolean; label*: text; milestoneOf*: id of Goal; notes: string; originalPhrase: string; progressStatus*: cos:ProgressStatus_…; regarding: id; url: anyURI

**ActionItem**: advancesGoal: id of Goal; assignedTo*: id of Person; completedOn: date; currency: string; derivedFrom: id of Source; description: string; dueDate: date; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; priority: cos:PriorityLevel_…; progressStatus*: cos:ProgressStatus_…; regarding: id; url: anyURI

**CareerPath**: currency: string; derivedFrom: id of Source; description: string; hasStep*: id of PathStep; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; pathOf*: id of Person; regarding: id; url: anyURI

**PathStep**: currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; notes: string; originalPhrase: string; regarding: id; stepOrder*: integer; stepRole*: id of Role; url: anyURI

**Application**: applicationStatus*: cos:ApplicationStatus_…; closedOn: date; currency: string; derivedFrom: id of Source; description: string; forOpportunity*: id of Opportunity; isConfidential: boolean; label: text; notes: string; originalPhrase: string; outcomeNote: string; referredBy: id of Person; regarding: id; submittedBy*: id of Person; submittedOn: date; url: anyURI; usedDocument: id of CareerDocument

**Interaction**: currency: string; derivedFrom: id of Source; description: string; interactionOf*: id of Person; interactionType: cos:InteractionType_…; involves*: id of Person; isConfidential: boolean; label: text; notes: string; occurredOn*: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; regarding: id; url: anyURI

**Relationship**: contactCadenceDays: integer; currency: string; derivedFrom: id of Source; description: string; endDate: date; endDatePrecision: cos:DatePrecision_…; isConfidential: boolean; label: text; notes: string; originalPhrase: string; regarding: id; relationshipOf*: id of Person; relationshipType*: cos:RelationshipType_…; startDate: date; startDatePrecision: cos:DatePrecision_…; strength: integer; url: anyURI; withPerson*: id of Person

**Reflection**: currency: string; derivedFrom: id of Source; description*: string; energyRating: integer; isConfidential: boolean; label: text; lessonLearned: string; notes: string; occurredOn*: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; reflectionBy*: id of Person; regarding: id; satisfactionRating: integer; url: anyURI

**Source**: contentHash: string; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; notes: string; originalPhrase: string; regarding: id; retrievedOn*: date; savedCopy: string; sourceType*: cos:SourceType_…; url: anyURI

**OpenQuestion**: aboutClaim: id of Claim; affects: id; answerText: string; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; notes: string; occurredOn*: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; questionOf*: id of Person; questionStatus*: cos:QuestionStatus_…; questionText*: string; regarding: id; url: anyURI

**Claim**: claimAbout*: id; claimOrigin*: cos:ClaimOrigin_…; claimProperty*: id; claimedResource: id; claimedValue: literal; confirmedOn: date; currency: string; derivedFrom*: id of Source; description: string; isConfidential: boolean; label: text; locator: string; notes: string; originalPhrase: string; quotedText: string; regarding: id; reviewState*: cos:ReviewState_…; url: anyURI

**Location**: city: string; countryCode: string; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; regarding: id; url: anyURI

**Credential**: awardedTo*: id of Person; credentialId: string; currency: string; derivedFrom: id of Source; description: string; earnedThrough: id of LearningActivity; expiresOn: date; isConfidential: boolean; issuedBy: id of Organization; issuedOn: date; issuedOnPrecision: cos:DatePrecision_…; label: text; notes: string; ofQualification*: id of Qualification; originalPhrase: string; regarding: id; url: anyURI

**SecurityClearance**: certifiesSkill: id of Skill; currency: string; derivedFrom: id of Source; description: string; fieldOfStudy: string; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; providedBy: id of Organization; regarding: id; url: anyURI

