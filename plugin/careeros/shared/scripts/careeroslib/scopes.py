"""What each skill may write and read.

Write scope: the kinds of record a skill may create or change. Target Job,
which reads outside pages, cannot touch the person's own records. Read
scope: the named queries a skill may run; pay, feedback and private notes
are only reachable through the queries listed for the skills that need them.
"""
from __future__ import annotations

WRITE_SCOPE: dict[str, list[str]] = {
    "career-home": [
        "Person", "TransitionProfile", "ScreeningProfile", "WorkAuthorization", "PreferenceProfile",
        "CompensationPackage", "CompensationComponent", "CareerVision", "Goal", "Milestone", "ActionItem",
        "CareerPath", "PathStep", "Application", "Interaction", "Relationship", "Reflection", "Source",
        "OpenQuestion", "Claim", "Location", "Industry", "WorkValue", "Credential", "SecurityClearance",
    ],
    "profile-builder": [
        "Person", "Organization", "Location", "Industry", "Role", "Position", "CareerEvent", "Project",
        "Skill", "SkillProficiency", "Qualification", "Credential", "LearningActivity", "Achievement",
        "Metric", "Artifact", "Source", "Claim", "OpenQuestion", "Feedback", "PerformanceReview",
        "CompensationPackage", "CompensationComponent", "Relationship",
    ],
    "achievement-capture": [
        "Achievement", "Metric", "Person", "Skill", "Artifact", "Project", "Source", "Claim",
        "OpenQuestion", "Relationship", "SkillProficiency",
    ],
    "target-job": [
        "Opportunity", "Requirement", "Organization", "Location", "Industry", "Role", "Skill",
        "CompensationPackage", "CompensationComponent", "Source", "Interaction", "OpenQuestion", "Person",
    ],
    "skill-gap": [
        "GapAssessment", "GapItem", "Goal", "LearningActivity", "ActionItem", "Milestone",
        "SkillProficiency", "Skill", "Source", "OpenQuestion",
    ],
    "resume-builder": [
        "CareerDocument", "ResumeLine", "ApprovedStatement", "Claim", "Person", "Source", "OpenQuestion",
        "Application",
    ],
}
# Skills that read outside content: may not create or change the career owner's own record.
OUTSIDE_READERS = {"target-job"}

# Kinds of record that are only saved after the person agrees.
ASK_FIRST_CLASSES = ["Goal", "ActionItem", "Milestone", "LearningActivity", "ApprovedStatement", "GapAssessment"]
