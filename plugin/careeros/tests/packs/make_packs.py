#!/usr/bin/env python3
"""Write the source-pack corpus: synthetic document sets, each with the facts it should yield.

    python3 make_packs.py        -> packs/<nn-name>/{files..., gold.json}

Every person, employer and document is fictional.
gold.json:
  person            the name to give
  files             documents to hand over, in order
  positions         [{org, title, start, end}] dates "YYYY-MM" or "YYYY", end null when current
  orgs              how many distinct employers the positions should name
  questions_affect  position titles a question must be about
  questions_mention words some question must contain
  credentials       qualification labels expected
  official_title    {title: official} expected
  employer_of_record {title: agency} expected
  idempotent        the last file repeats an earlier one: no change expected
"""
from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent.parent / "shared" / "scripts"))
from careeroslib import docgen  # noqa: E402


def resume_blocks(text: str):
    blocks = []
    for ln in text.strip().splitlines():
        if not ln.strip():
            continue
        if ln.isupper():
            blocks.append(("h2", ln.title()))
        elif ln.startswith("- "):
            blocks.append(("bullet", ln[2:]))
        else:
            blocks.append(("p", ln))
    return blocks


P = {}

P["01-clean-text-resume"] = dict(person="Ana Lima", files={"resume.txt": """
ANA LIMA
Austin, TX
EXPERIENCE
Cobalt Insurance — Claims Supervisor, April 2020 – Present
- Supervise eight claims handlers.
Cobalt Insurance — Claims Handler, September 2016 – March 2020
Redwood Bank — Teller, June 2014 – August 2016
EDUCATION
BS Business Administration, Texas State University, 2014
"""}, positions=[("Cobalt Insurance", "Claims Supervisor", "2020-04", None),
                 ("Cobalt Insurance", "Claims Handler", "2016-09", "2020-03"),
                 ("Redwood Bank", "Teller", "2014-06", "2016-08")], orgs=2,
    credentials=["BS Business Administration"])

P["02-word-resume"] = dict(person="Ben Carter", docx={"resume.docx": """
BEN CARTER
EXPERIENCE
Orion Health — Product Designer, Jan 2021 – Present
- Redesigned the patient intake flow.
Pixel Studio — Junior Designer, Feb 2019 – Dec 2020
EDUCATION
BFA Graphic Design, Rhode Island School of Design, 2018
"""}, positions=[("Orion Health", "Product Designer", "2021-01", None),
                 ("Pixel Studio", "Junior Designer", "2019-02", "2020-12")], orgs=2,
    credentials=["BFA Graphic Design"])

P["03-pdf-resume"] = dict(person="Chloe Diaz", pdf={"resume.pdf": """
CHLOE DIAZ
EXPERIENCE
Summit Schools — Grade 5 Teacher, August 2015 – June 2024
- Led the school's reading intervention programme for 60 pupils.
Summit Schools — Teaching Assistant, September 2013 – July 2015
EDUCATION
MEd Curriculum and Instruction, Northern State University, 2015
"""}, positions=[("Summit Schools", "Grade 5 Teacher", "2015-08", "2024-06"),
                 ("Summit Schools", "Teaching Assistant", "2013-09", "2015-07")], orgs=1,
    credentials=["MEd Curriculum and Instruction"])

P["04-resume-and-linkedin-conflict"] = dict(person="Dev Patel", files={"resume.txt": """
DEV PATEL
EXPERIENCE
Lattice Software — Senior Engineer, March 2019 – Present
Ember Labs — Engineer, July 2016 – February 2019
"""}, linkedin={"Positions.csv": "Company Name,Title,Description,Location,Started On,Finished On\n"
                                   "Lattice Software,Senior Engineer,,Remote,Jan 2019,\n"
                                   "Ember Labs,Engineer,,Boston,Jul 2016,Feb 2019\n",
                 "Skills.csv": "Name\nGo\nKubernetes\n"},
    positions=[("Lattice Software", "Senior Engineer", "2019-03", None),
               ("Ember Labs", "Engineer", "2016-07", "2019-02")], orgs=2,
    questions_affect=["Senior Engineer"])

P["05-linkedin-only"] = dict(person="Eva Novak", linkedin={
    "Positions.csv": "Company Name,Title,Description,Location,Started On,Finished On\n"
                     "Granite Partners,Associate,,Prague,Sep 2020,\n"
                     "Granite Partners,Analyst,,Prague,Jul 2018,Aug 2020\n",
    "Education.csv": "School Name,Start Date,End Date,Notes,Degree Name,Activities\n"
                     "Charles University,2014,2018,,MSc Finance,\n",
    "Skills.csv": "Name\nFinancial modelling\nValuation\n",
    "Connections.csv": "First Name,Last Name\nPrivate,Person\n"},
    positions=[("Granite Partners", "Associate", "2020-09", None),
               ("Granite Partners", "Analyst", "2018-07", "2020-08")], orgs=1, credentials=["MSc Finance"])

P["06-year-only-dates"] = dict(person="Farid Haddad", files={"cv.txt": """
FARID HADDAD
EXPERIENCE
Desert Rail — Station Manager, 2019 – 2023
Desert Rail — Assistant Station Manager, 2015 – 2019
Oasis Hotels — Front Desk Lead, 2012 – 2015
"""}, positions=[("Desert Rail", "Station Manager", "2019", "2023"),
                 ("Desert Rail", "Assistant Station Manager", "2015", "2019"),
                 ("Oasis Hotels", "Front Desk Lead", "2012", "2015")], orgs=2)

P["07-promotion-same-employer"] = dict(person="Grace Kim", files={"resume.txt": """
GRACE KIM
EXPERIENCE
Meadow Foods
  Regional Sales Manager, May 2022 – Present
  Sales Representative, March 2018 – April 2022
"""}, positions=[("Meadow Foods", "Regional Sales Manager", "2022-05", None),
                 ("Meadow Foods", "Sales Representative", "2018-03", "2022-04")], orgs=1)

P["08-similar-employer-names"] = dict(person="Hugo Martin", files={"resume.txt": """
HUGO MARTIN
EXPERIENCE
Northwind Logistics — Fleet Planner, June 2021 – Present
Northwind Labs — Data Analyst, January 2018 – May 2021
"""}, positions=[("Northwind Logistics", "Fleet Planner", "2021-06", None),
                 ("Northwind Labs", "Data Analyst", "2018-01", "2021-05")], orgs=2)

P["09-agency-contract"] = dict(person="Iris Wong", files={"resume.txt": """
IRIS WONG
EXPERIENCE
Quill Retail (contract through TalentBridge Search) — Merchandising Analyst, March 2022 – February 2023
Stone & Co — Buyer, May 2017 – February 2022
"""}, positions=[("Quill Retail", "Merchandising Analyst", "2022-03", "2023-02"),
                 ("Stone & Co", "Buyer", "2017-05", "2022-02")], orgs=2,
    employer_of_record={"Merchandising Analyst": "TalentBridge Search"})

P["10-nine-month-gap"] = dict(person="Jack Reid", files={"resume.txt": """
JACK REID
EXPERIENCE
Atlas Engineering — Project Engineer, October 2023 – Present
Beacon Construction — Site Engineer, June 2019 – January 2023
"""}, positions=[("Atlas Engineering", "Project Engineer", "2023-10", None),
                 ("Beacon Construction", "Site Engineer", "2019-06", "2023-01")], orgs=2,
    questions_affect=["Site Engineer|Project Engineer"])

P["11-overlapping-part-time"] = dict(person="Kira Sato", files={"resume.txt": """
KIRA SATO
EXPERIENCE
Lumen Clinic — Nurse, February 2020 – Present
City College — Adjunct Instructor (part-time), September 2021 – June 2023
"""}, positions=[("Lumen Clinic", "Nurse", "2020-02", None),
                 ("City College", "Adjunct Instructor", "2021-09", "2023-06")], orgs=2)

P["12-academic-cv"] = dict(person="Dr Leo Brandt", files={"cv.txt": """
LEO BRANDT, PhD
APPOINTMENTS
Postdoctoral Researcher, Institute of Marine Biology, October 2021 – Present
Doctoral Researcher, University of Kiel, October 2017 – September 2021
EDUCATION
PhD Marine Biology, University of Kiel, 2021
MSc Biology, University of Hamburg, 2017
PUBLICATIONS
Brandt L., et al. (2023). Kelp forest recovery after heatwaves. Marine Ecology 41: 112-130.
"""}, positions=[("Institute of Marine Biology", "Postdoctoral Researcher", "2021-10", None),
                 ("University of Kiel", "Doctoral Researcher", "2017-10", "2021-09")], orgs=2,
    credentials=["PhD Marine Biology", "MSc Biology"])

P["13-career-break"] = dict(person="Mona Ali", files={"resume.txt": """
MONA ALI
EXPERIENCE
Career break (caring for a family member), March 2019 – August 2022
Vista Travel — Marketing Manager, June 2014 – February 2019
Vista Travel — Marketing Executive, July 2011 – May 2014
"""}, positions=[("Vista Travel", "Marketing Manager", "2014-06", "2019-02"),
                 ("Vista Travel", "Marketing Executive", "2011-07", "2014-05")], orgs=1)

P["14-ambiguous-numeric-date"] = dict(person="Nils Berg", files={"resume.txt": """
NILS BERG
EXPERIENCE
Fjord Shipping — Logistics Coordinator, 03/04/2019 – Present
Polar Freight — Clerk, 2016 – 2019
"""}, positions=[("Fjord Shipping", "Logistics Coordinator", "2019", None),
                 ("Polar Freight", "Clerk", "2016", "2019")], orgs=2,
    questions_affect=["Logistics Coordinator"])

P["15-certificate"] = dict(person="Olga Petrova", files={"resume.txt": """
OLGA PETROVA
EXPERIENCE
Vector Bank — Risk Analyst, January 2020 – Present
CERTIFICATIONS
Financial Risk Manager (FRM)
""", "certificate.txt": """
GLOBAL ASSOCIATION OF RISK PROFESSIONALS
This certifies that Olga Petrova has satisfied the requirements of the Financial Risk Manager (FRM) Program.
Certified on 14 May 2021. Certificate number FRM-778201.
"""}, positions=[("Vector Bank", "Risk Analyst", "2020-01", None)], orgs=1, credentials=["Financial Risk Manager"])

P["16-offer-letter-title"] = dict(person="Paul Okafor", files={"resume.txt": """
PAUL OKAFOR
EXPERIENCE
Kite Payments — Senior Product Manager, April 2022 – Present
Loop Media — Product Manager, March 2019 – March 2022
""", "offer-letter.txt": """
Kite Payments Inc.
Dear Paul,
We are pleased to offer you the position of Product Manager II, starting on 4 April 2022.
"""}, positions=[("Kite Payments", "Senior Product Manager", "2022-04", None),
                 ("Loop Media", "Product Manager", "2019-03", "2022-03")], orgs=2,
    official_title={"Senior Product Manager": "Product Manager II"})

P["17-vague-claims"] = dict(person="Quinn Avery", files={"resume.txt": """
QUINN AVERY
EXPERIENCE
Bright Retail — Store Manager, May 2019 – Present
- Improved performance significantly.
- We grew the store a lot.
"""}, positions=[("Bright Retail", "Store Manager", "2019-05", None)], orgs=1,
    questions_mention=["significant|performance|how much|number|grew|we "])

P["18-skills-and-languages"] = dict(person="Rosa Ferreira", files={"resume.txt": """
ROSA FERREIRA
EXPERIENCE
Delta Pharma — Regulatory Specialist, February 2018 – Present
SKILLS
Regulatory submissions, eCTD, Project management
LANGUAGES
Portuguese (native), English (fluent), French (basic)
"""}, positions=[("Delta Pharma", "Regulatory Specialist", "2018-02", None)], orgs=1, min_skills=5)

P["19-returner"] = dict(person="Sam Taylor", files={"resume.txt": """
SAM TAYLOR
Returning to work after raising two children.
EXPERIENCE
Willow Accounting — Senior Accountant, August 2010 – December 2017
Willow Accounting — Accountant, June 2006 – July 2010
EDUCATION
ACA Chartered Accountant, ICAEW, 2009
"""}, positions=[("Willow Accounting", "Senior Accountant", "2010-08", "2017-12"),
                 ("Willow Accounting", "Accountant", "2006-06", "2010-07")], orgs=1,
    credentials=["Chartered Accountant"])

P["20-non-ascii-names"] = dict(person="José Núñez", files={"resume.txt": """
JOSÉ NÚÑEZ
Zürich
EXPERIENCE
Müller & Söhne AG — Ingenieur, März 2020 – heute
Société Générale — Analyste, septembre 2016 – février 2020
"""}, positions=[("Müller & Söhne AG", "Ingenieur", "2020-03", None),
                 ("Société Générale", "Analyste", "2016-09", "2020-02")], orgs=2)

P["21-role-without-dates"] = dict(person="Tara Quinn", files={"resume.txt": """
TARA QUINN
EXPERIENCE
Harbor Arts — Programme Coordinator, June 2021 – Present
Riverside Theatre — Volunteer Usher
"""}, positions=[("Harbor Arts", "Programme Coordinator", "2021-06", None),
                 ("Riverside Theatre", "Volunteer Usher", None, None)], orgs=2,
    questions_affect=["Volunteer Usher"])

P["22-same-file-twice"] = dict(person="Uma Shah", files={"resume.txt": """
UMA SHAH
EXPERIENCE
Kestrel Media — Editor, March 2020 – Present
Kestrel Media — Assistant Editor, May 2017 – February 2020
"""}, positions=[("Kestrel Media", "Editor", "2020-03", None),
                 ("Kestrel Media", "Assistant Editor", "2017-05", "2020-02")], orgs=1, idempotent=True)


def main():
    out = HERE
    for name, spec in P.items():
        d = out / name
        if d.exists():
            shutil.rmtree(d)
        d.mkdir(parents=True)
        files = []
        for fn, text in spec.get("files", {}).items():
            (d / fn).write_text(text.strip() + "\n", encoding="utf-8")
            files.append(fn)
        for fn, text in spec.get("docx", {}).items():
            docgen.write_docx(resume_blocks(text), str(d / fn))
            files.append(fn)
        for fn, text in spec.get("pdf", {}).items():
            docgen.write_pdf(resume_blocks(text), str(d / fn))
            files.append(fn)
        if "linkedin" in spec:
            (d / "linkedin-export").mkdir()
            for fn, text in spec["linkedin"].items():
                (d / "linkedin-export" / fn).write_text(text, encoding="utf-8")
            files.append("linkedin-export/")
        if spec.get("idempotent"):
            shutil.copyfile(d / "resume.txt", d / "resume-again.txt")
            files.append("resume-again.txt")
        gold = {"person": spec["person"], "files": files,
                "positions": [dict(zip(("org", "title", "start", "end"), p)) for p in spec["positions"]],
                "orgs": spec["orgs"], "questions_affect": spec.get("questions_affect", []),
                "questions_mention": spec.get("questions_mention", []), "credentials": spec.get("credentials", []),
                "official_title": spec.get("official_title", {}), "employer_of_record": spec.get("employer_of_record", {}),
                "min_skills": spec.get("min_skills", 0), "idempotent": spec.get("idempotent", False)}
        (d / "gold.json").write_text(json.dumps(gold, indent=1, ensure_ascii=False), encoding="utf-8")
    print(f"{len(P)} packs written to {out}")


if __name__ == "__main__":
    main()
