# Records skill-gap may write

Field: type. `id` = a record id; `cos:Class_Value` = a controlled value. * = required.

**GapAssessment**: assessesTarget*: id; assessmentOf*: id of Person; currency: string; derivedFrom: id of Source; description: string; graphRevision: string; hasGapItem*: id of GapItem; isConfidential: boolean; label: text; levelComparison: cos:LevelComparison_…; notes: string; occurredOn*: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; recommendationReason: string; regarding: id; routeRecommendation: cos:RouteRecommendation_…; url: anyURI

**GapItem**: bridgeStatement: string; bridgeStatus: cos:BridgeStatus_…; currency: string; derivedFrom: id of Source; description: string; forRequirement*: id of Requirement; gapResponse: cos:GapResponse_…; gapResult*: cos:GapResult_…; isConfidential: boolean; judgedBy: cos:AssessmentSource_…; label: text; levelWasAsked: boolean; levelWasHeld: boolean; notes: string; originalPhrase: string; regarding: id; supportingAchievement: id of Achievement; url: anyURI

**CompensationGoal**: completedOn: date; currency*: string; derivedFrom: id of Source; description: string; dueDate: date; goalOf*: id of Person; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; priority: cos:PriorityLevel_…; progressPercent: integer; progressStatus*: cos:ProgressStatus_…; regarding: id; subGoalOf: id of Goal; successCriterion: string; supportsVision: id of CareerVision; targetAmount*: decimal; url: anyURI

**Goal**: completedOn: date; currency: string; derivedFrom: id of Source; description: string; dueDate: date; goalOf*: id of Person; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; priority: cos:PriorityLevel_…; progressPercent: integer; progressStatus*: cos:ProgressStatus_…; regarding: id; subGoalOf: id of Goal; successCriterion: string; supportsVision: id of CareerVision; url: anyURI

**RoleGoal**: completedOn: date; currency: string; derivedFrom: id of Source; description: string; dueDate: date; goalOf*: id of Person; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; priority: cos:PriorityLevel_…; progressPercent: integer; progressStatus*: cos:ProgressStatus_…; regarding: id; subGoalOf: id of Goal; successCriterion: string; supportsVision: id of CareerVision; targetsRole*: id of Role; url: anyURI

**SkillGoal**: completedOn: date; currency: string; derivedFrom: id of Source; description: string; dueDate: date; goalOf*: id of Person; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; priority: cos:PriorityLevel_…; progressPercent: integer; progressStatus*: cos:ProgressStatus_…; regarding: id; subGoalOf: id of Goal; successCriterion: string; supportsVision: id of CareerVision; targetLevel*: cos:ProficiencyLevel_…; targetsSkill*: id of Skill; url: anyURI

**LearningActivity**: advancesGoal: id of Goal; cost: decimal; currency: string; derivedFrom: id of Source; description: string; developsSkill: id of Skill; effortHours: decimal; endDate: date; endDatePrecision: cos:DatePrecision_…; isConfidential: boolean; label*: text; learningFormat: cos:LearningFormat_…; notes: string; originalPhrase: string; progressStatus*: cos:ProgressStatus_…; providedBy: id of Organization; regarding: id; startDate: date; startDatePrecision: cos:DatePrecision_…; towardQualification: id of Qualification; undertakenBy*: id of Person; url: anyURI

**ActionItem**: advancesGoal: id of Goal; assignedTo*: id of Person; completedOn: date; currency: string; derivedFrom: id of Source; description: string; dueDate: date; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; priority: cos:PriorityLevel_…; progressStatus*: cos:ProgressStatus_…; regarding: id; url: anyURI

**Milestone**: completedOn: date; currency: string; derivedFrom*: id of Source; description: string; dueDate: date; isConfidential: boolean; label*: text; milestoneOf*: id of Goal; notes: string; originalPhrase: string; progressStatus*: cos:ProgressStatus_…; regarding: id; url: anyURI

**SkillProficiency**: assessedOn: date; assessmentSource: cos:AssessmentSource_…; atLevel: cos:ProficiencyLevel_…; currency: string; derivedFrom: id of Source; description: string; evidencedBy: id; interestLevel: integer; isConfidential: boolean; label: text; lastUsedOn: date; notes: string; ofSkill*: id of Skill; originalPhrase: string; proficiencyOf*: id of Person; regarding: id; url: anyURI; yearsOfExperience: decimal

**Skill**: broaderSkill: id of Skill; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; regarding: id; relatedSkill: id of Skill; skillCategory: cos:SkillCategory_…; url: anyURI

**Source**: contentHash: string; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; notes: string; originalPhrase: string; regarding: id; retrievedOn*: date; savedCopy: string; sourceType*: cos:SourceType_…; url: anyURI

**OpenQuestion**: aboutClaim: id of Claim; affects: id; answerText: string; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; notes: string; occurredOn*: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; questionOf*: id of Person; questionStatus*: cos:QuestionStatus_…; questionText*: string; regarding: id; url: anyURI

