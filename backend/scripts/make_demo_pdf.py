"""Generate the synthetic demo resume at <repo>/demo-resume.pdf.

Run from backend/ AFTER installing requirements:
    python -m scripts.make_demo_pdf

The layout is intentionally plain (headings + "Role -  Company (dates)" lines)
so both the LLM with the anti-hallucination prompt and the offline heuristic
extractor can read it. Two links are real PDF link annotations, exercising
the embedded-link extraction path.
"""

from pathlib import Path

import fitz

TEXT = """Aarav Mehta
Product Engineer building calm, fast web apps
aarav.mehta@example.com | +91 98200 00000 | Bengaluru, India
github.com/aaravmehta | linkedin.com/in/aaravmehta

SUMMARY
Software engineer with five years of experience shipping consumer web products, from early prototypes to services used by millions. I care about readable code, honest metrics, and interfaces that respect the reader's time.

EXPERIENCE
Senior Software Engineer -  Northwind Labs (2022-Present)
- Led the rebuild of the customer dashboard in React and TypeScript, cutting load time by 40%.
- Designed the API layer used by web and mobile clients serving 2M monthly users.

Software Engineer -  Craftbase Studio (2020-2022)
- Built marketing sites and internal tools for 15 clients across fintech and retail.

PROJECTS
PaperTrail -  React, FastAPI, PostgreSQL
A reading-list app that turns saved articles into a weekly digest email.
github.com/aaravmehta/papertrail

LedgerLite -  TypeScript, Vite
Personal budgeting dashboard with local-first storage.

SKILLS
Frontend: React, TypeScript, Tailwind CSS, Vite
Backend: Python, FastAPI, PostgreSQL, Redis
Tools: Git, Docker, Linux

EDUCATION
B.Tech, Computer Science -  Institute of Technology, Pune (2016-2020)

CERTIFICATIONS
AWS Certified Solutions Architect -  Associate (Amazon Web Services, 2023)

ACHIEVEMENTS
Best Performance Award -  Northwind Labs, 2023
"""

LINKS = {
    "github.com/aaravmehta/papertrail": "https://github.com/aaravmehta/papertrail",
    "linkedin.com/in/aaravmehta": "https://www.linkedin.com/in/aaravmehta",
    "github.com/aaravmehta": "https://github.com/aaravmehta",
}


def build() -> Path:
    out = Path(__file__).resolve().parents[2] / "demo-resume.pdf"
    doc = fitz.open()
    page = doc.new_page(width=612, height=792)
    rect = fitz.Rect(48, 48, 564, 744)
    page.insert_textbox(rect, TEXT, fontsize=10.5, fontname="helv", lineheight=1.35)
    for label, uri in LINKS.items():
        for hit in page.search_for(label):
            page.insert_link({"kind": fitz.LINK_URI, "from": hit, "uri": uri})
    doc.save(str(out))
    doc.close()
    return out


if __name__ == "__main__":
    print(build())
