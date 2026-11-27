# Records target-job may write

Field: type. `id` = a record id; `cos:Class_Value` = a controlled value. * = required.

**ContractEngagement**: atOrganization: id of Organization; closesOn: date; contactPerson: id of Person; currency: string; derivedFrom*: id of Source; description: string; directReports: integer; employmentType: cos:EmploymentType_…; forRole: id of Role; hasCompensation: id of CompensationPackage; hasRequirement: id of Requirement; hasSkillRequirement: id of SkillRequirement; interestLevel: integer; isConfidential: boolean; isOpen: boolean; jobTitle: string; label*: text; lastSeenOpenOn: date; levelWording: string; locatedIn: id of Location; managerTitle: string; notes: string; originalPhrase: string; postedBy: id of Organization; postedOn: date; referredBy: id of Person; regarding: id; repostedOn: date; requiresQualification: id of Qualification; requisitionId: string; responsibility: string; sourcedVia: cos:OpportunitySource_…; teamSize: integer; url: anyURI; workArrangement: cos:WorkArrangement_…

**InternalOpening**: atOrganization: id of Organization; closesOn: date; contactPerson: id of Person; currency: string; derivedFrom*: id of Source; description: string; directReports: integer; employmentType: cos:EmploymentType_…; forRole: id of Role; hasCompensation: id of CompensationPackage; hasRequirement: id of Requirement; hasSkillRequirement: id of SkillRequirement; interestLevel: integer; isConfidential: boolean; isOpen: boolean; jobTitle: string; label*: text; lastSeenOpenOn: date; levelWording: string; locatedIn: id of Location; managerTitle: string; notes: string; originalPhrase: string; postedBy: id of Organization; postedOn: date; referredBy: id of Person; regarding: id; repostedOn: date; requiresQualification: id of Qualification; requisitionId: string; responsibility: string; sourcedVia: cos:OpportunitySource_…; teamSize: integer; url: anyURI; workArrangement: cos:WorkArrangement_…

**JobOpening**: atOrganization: id of Organization; closesOn: date; contactPerson: id of Person; currency: string; derivedFrom*: id of Source; description: string; directReports: integer; employmentType: cos:EmploymentType_…; forRole: id of Role; hasCompensation: id of CompensationPackage; hasRequirement: id of Requirement; hasSkillRequirement: id of SkillRequirement; interestLevel: integer; isConfidential: boolean; isOpen: boolean; jobTitle: string; label*: text; lastSeenOpenOn: date; levelWording: string; locatedIn: id of Location; managerTitle: string; notes: string; originalPhrase: string; postedBy: id of Organization; postedOn: date; referredBy: id of Person; regarding: id; repostedOn: date; requiresQualification: id of Qualification; requisitionId: string; responsibility: string; sourcedVia: cos:OpportunitySource_…; teamSize: integer; url: anyURI; workArrangement: cos:WorkArrangement_…

**Opportunity**: atOrganization: id of Organization; closesOn: date; contactPerson: id of Person; currency: string; derivedFrom*: id of Source; description: string; directReports: integer; employmentType: cos:EmploymentType_…; forRole: id of Role; hasCompensation: id of CompensationPackage; hasRequirement: id of Requirement; hasSkillRequirement: id of SkillRequirement; interestLevel: integer; isConfidential: boolean; isOpen: boolean; jobTitle: string; label*: text; lastSeenOpenOn: date; levelWording: string; locatedIn: id of Location; managerTitle: string; notes: string; originalPhrase: string; postedBy: id of Organization; postedOn: date; referredBy: id of Person; regarding: id; repostedOn: date; requiresQualification: id of Qualification; requisitionId: string; responsibility: string; sourcedVia: cos:OpportunitySource_…; teamSize: integer; url: anyURI; workArrangement: cos:WorkArrangement_…

**EligibilityRequirement**: currency: string; derivedFrom: id of Source; description: string; eligibilityKind*: cos:EligibilityKind_…; importance: cos:RequirementImportance_…; isConfidential: boolean; label: text; locatedIn: id of Location; notes: string; onSiteDaysPerWeek: integer; originalPhrase: string; regarding: id; requiredQualification: id of Qualification; requirementTier: cos:RequirementTier_…; sponsorshipAvailable: boolean; travelPercent: integer; url: anyURI

**ExperienceRequirement**: currency: string; derivedFrom: id of Source; description: string; experienceIn: string; importance: cos:RequirementImportance_…; isConfidential: boolean; label: text; minYears*: decimal; notes: string; originalPhrase: string; regarding: id; requirementTier: cos:RequirementTier_…; url: anyURI

**QualificationRequirement**: currency: string; derivedFrom: id of Source; description: string; importance: cos:RequirementImportance_…; isConfidential: boolean; label: text; notes: string; originalPhrase: string; regarding: id; requiredQualification*: id of Qualification; requirementTier: cos:RequirementTier_…; url: anyURI

**Requirement**: currency: string; derivedFrom: id of Source; description: string; importance: cos:RequirementImportance_…; isConfidential: boolean; label: text; notes: string; originalPhrase: string; regarding: id; requirementTier: cos:RequirementTier_…; url: anyURI

**SkillRequirement**: atLevel: cos:ProficiencyLevel_…; currency: string; derivedFrom: id of Source; description: string; importance: cos:RequirementImportance_…; isConfidential: boolean; label: text; notes: string; ofSkill*: id of Skill; originalPhrase: string; regarding: id; requirementTier: cos:RequirementTier_…; url: anyURI

**Organization**: currency: string; derivedFrom: id of Source; description: string; email: string; inIndustry: cos:Industry_…; isConfidential: boolean; label*: text; locatedIn: id of Location; notes: string; organizationType: cos:OrganizationType_…; originalPhrase: string; regarding: id; url: anyURI

**Location**: city: string; countryCode: string; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; regarding: id; url: anyURI

**Role**: careerTrack: cos:CareerTrack_…; currency: string; derivedFrom: id of Source; description: string; hasRequirement: id of Requirement; hasSkillRequirement: id of SkillRequirement; isConfidential: boolean; jobFunction: cos:JobFunction_…; label*: text; notes: string; originalPhrase: string; progressesTo: id of Role; regarding: id; requiresQualification: id of Qualification; seniorityLevel: cos:SeniorityLevel_…; url: anyURI

**Skill**: broaderSkill: id of Skill; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label*: text; notes: string; originalPhrase: string; regarding: id; relatedSkill: id of Skill; skillCategory: cos:SkillCategory_…; url: anyURI

**CompensationPackage**: currency*: string; derivedFrom*: id of Source; description: string; effectiveFrom: date; hasComponent*: id of CompensationComponent; isConfidential: boolean; label: text; notes: string; originalPhrase: string; regarding: id; url: anyURI

**BaseSalary**: amount: decimal; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; maxAmount: decimal; minAmount: decimal; notes: string; originalPhrase: string; payPeriod*: cos:PayPeriod_…; regarding: id; url: anyURI

**Benefit**: amount: decimal; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; maxAmount: decimal; minAmount: decimal; notes: string; originalPhrase: string; payPeriod*: cos:PayPeriod_…; regarding: id; url: anyURI

**CompensationComponent**: amount: decimal; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; maxAmount: decimal; minAmount: decimal; notes: string; originalPhrase: string; payPeriod*: cos:PayPeriod_…; regarding: id; url: anyURI

**EquityGrant**: amount: decimal; currency: string; derivedFrom: id of Source; description: string; grantValue: decimal; isConfidential: boolean; label: text; maxAmount: decimal; minAmount: decimal; notes: string; originalPhrase: string; payPeriod*: cos:PayPeriod_…; regarding: id; url: anyURI; vestingMonths: integer

**SigningBonus**: amount: decimal; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; maxAmount: decimal; minAmount: decimal; notes: string; originalPhrase: string; payPeriod*: cos:PayPeriod_…; regarding: id; url: anyURI

**VariablePay**: amount: decimal; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; maxAmount: decimal; minAmount: decimal; notes: string; originalPhrase: string; payPeriod*: cos:PayPeriod_…; regarding: id; url: anyURI

**Source**: contentHash: string; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; notes: string; originalPhrase: string; regarding: id; retrievedOn*: date; savedCopy: string; sourceType*: cos:SourceType_…; url: anyURI

**Interaction**: currency: string; derivedFrom: id of Source; description: string; interactionOf*: id of Person; interactionType: cos:InteractionType_…; involves*: id of Person; isConfidential: boolean; label: text; notes: string; occurredOn*: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; regarding: id; url: anyURI

**OpenQuestion**: aboutClaim: id of Claim; affects: id; answerText: string; currency: string; derivedFrom: id of Source; description: string; isConfidential: boolean; label: text; notes: string; occurredOn*: date; occurredOnPrecision: cos:DatePrecision_…; originalPhrase: string; questionOf*: id of Person; questionStatus*: cos:QuestionStatus_…; questionText*: string; regarding: id; url: anyURI

**Person**: currency: string; derivedFrom: id of Source; description: string; email: string; headline: string; isCareerOwner: boolean; isConfidential: boolean; label*: text; locatedIn: id of Location; notes: string; originalPhrase: string; phone: string; regarding: id; summary: string; url: anyURI

