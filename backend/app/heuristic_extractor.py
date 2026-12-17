"""Offline fallback structuring (used only when GROQ_API_KEY is unset).

This is a deliberately simple, extractive section parser: it splits the
resume text on common section headings and reads each section's lines. It
cannot invent data because it only rearranges text that is present — the
same anti-hallucination guarantee as the LLM path, without a network call.
It is best-effort (real-world PDF layouts vary); with a Groq key configured
the LLM path handles the semantic structuring instead.
"""

import re

from app.regex_extractor import EMAIL_RE, PHONE_RE, label_for_url, normalize_url
from app.schemas import (
    Contact,
    EducationItem,
    ExperienceItem,
    LinkItem,
    NamedItem,
    PortfolioOut,
    ProjectItem,
    SkillGroup,
)

_SECTION_ALIASES = {
    "summary": "about",
    "about": "about",
    "profile": "about",
    "objective": "about",
    "experience": "experience",
    "work experience": "experience",
    "employment history": "experience",
    "professional experience": "experience",
    "education": "education",
    "skills": "skills",
    "technical skills": "skills",
    "projects": "projects",
    "certifications": "certifications",
    "certificates": "certifications",
    "achievements": "achievements",
    "awards": "achievements",
    "contact": "contact",
}

_BULLET_RE = re.compile(r"^[\s•\-–·*>]+")
_DATE_LINE_RE = re.compile(
    r"^(?P<head>.+?)\s+(?:—|--|–|-)\s+(?P<tail>.+?)\s*\((?P<dates>[^)]+)\)\s*$"
)
_HEAD_TAIL_RE = re.compile(r"^(?P<head>.+?)\s+(?:—|--|–|-)\s+(?P<tail>.+)$")
_YEAR_RE = re.compile(r"(19|20)\d{2}")


def _section_of(line: str) -> str | None:
    key = re.sub(r"[^a-z ]", "", line.strip().lower()).strip()
    key = re.sub(r"\s+", " ", key)
    if len(key) > 32:
        return None
    return _SECTION_ALIASES.get(key)


def _split_sections(lines: list[str]) -> tuple[list[str], dict[str, list[str]]]:
    header: list[str] = []
    sections: dict[str, list[str]] = {}
    current: str | None = None
    for line in lines:
        section = _section_of(line)
        if section:
            current = section
            sections.setdefault(current, [])
            continue
        if current is None:
            header.append(line)
        else:
            sections[current].append(line)
    return header, sections


def _clean(line: str) -> str:
    return _BULLET_RE.sub("", line.strip()).strip()


def _blocks(lines: list[str]) -> list[list[str]]:
    blocks: list[list[str]] = []
    current: list[str] = []
    for line in lines:
        if line.strip():
            current.append(line)
        elif current:
            blocks.append(current)
            current = []
    if current:
        blocks.append(current)
    return blocks


def _split_dates(dates: str) -> tuple[str | None, str | None]:
    parts = re.split(r"\s*(?:-|–|—|to)\s*", dates, flags=re.IGNORECASE)
    parts = [p.strip() for p in parts if p.strip()]
    if len(parts) >= 2:
        return parts[0], parts[1]
    return (parts[0] if parts else None), None


def _parse_contact_header(header: list[str]) -> tuple[str | None, str | None, Contact]:
    name = headline = None
    contact = Contact()
    links: list[LinkItem] = []
    seen: set[str] = set()

    nonempty = [l.strip() for l in header if l.strip()]
    if nonempty and "@" not in nonempty[0] and len(nonempty[0]) < 60:
        name = nonempty[0]
    if len(nonempty) > 1 and "@" not in nonempty[1] and len(nonempty[1]) < 100:
        headline = nonempty[1]

    for line in header:
        email_m = EMAIL_RE.search(line)
        if email_m and not contact.email:
            contact.email = email_m.group(0)
        if not contact.phone:
            phone_m = PHONE_RE.search(line)
            if phone_m:
                digits = re.sub(r"\D", "", phone_m.group(0))
                if 10 <= len(digits) <= 15:
                    contact.phone = phone_m.group(0).strip()
        for part in re.split(r"[|•·]", line):
            part = part.strip()
            href = normalize_url(part) if ("." in part and " " not in part) else None
            if href and href not in seen and "@" not in part:
                seen.add(href)
                links.append(LinkItem(label=label_for_url(href), url=href))
            elif (
                not contact.location
                and "," in part
                and "@" not in part
                and not PHONE_RE.search(part)
                and len(part) < 45
                and part not in (name, headline)
            ):
                contact.location = part
    contact.links = links
    return name, headline, contact


def _parse_experience(lines: list[str]) -> list[ExperienceItem]:
    items: list[ExperienceItem] = []
    for block in _blocks(lines):
        first = _clean(block[0])
        role = company = start = end = None
        m = _DATE_LINE_RE.match(first)
        if m:
            role, company = m.group("head").strip(), m.group("tail").strip()
            start, end = _split_dates(m.group("dates"))
        else:
            m2 = _HEAD_TAIL_RE.match(first)
            if m2:
                role, company = m2.group("head").strip(), m2.group("tail").strip()
            else:
                role = first
        bullets = [_clean(l) for l in block[1:] if _clean(l)]
        items.append(
            ExperienceItem(role=role, company=company, startDate=start, endDate=end, bullets=bullets)
        )
    return items


def _parse_education(lines: list[str]) -> list[EducationItem]:
    items: list[EducationItem] = []
    for block in _blocks(lines):
        first = _clean(block[0])
        degree = institution = field = start = end = None
        m = _DATE_LINE_RE.match(first)
        if m:
            degree, institution = m.group("head").strip(), m.group("tail").strip()
            start, end = _split_dates(m.group("dates"))
        else:
            m2 = _HEAD_TAIL_RE.match(first)
            if m2:
                degree, institution = m2.group("head").strip(), m2.group("tail").strip()
            else:
                degree = first
        if degree and "," in degree:
            degree, field = (p.strip() for p in degree.split(",", 1))
        items.append(
            EducationItem(
                degree=degree, institution=institution, field=field, startDate=start, endDate=end
            )
        )
    return items


def _parse_projects(lines: list[str]) -> list[ProjectItem]:
    items: list[ProjectItem] = []
    for block in _blocks(lines):
        first = _clean(block[0])
        name, techs = first, []
        m = _HEAD_TAIL_RE.match(first)
        if m:
            name = m.group("head").strip()
            techs = [t.strip() for t in re.split(r"[,•·]", m.group("tail")) if t.strip()]
        description_lines = [_clean(l) for l in block[1:] if _clean(l)]
        links: list[LinkItem] = []
        description_parts: list[str] = []
        for line in description_lines:
            href = normalize_url(line) if ("." in line and " " not in line) else None
            if href and "@" not in line:
                links.append(LinkItem(label=label_for_url(href), url=href))
            else:
                description_parts.append(line)
        items.append(
            ProjectItem(
                name=name,
                description=" ".join(description_parts) or None,
                technologies=techs,
                links=links,
            )
        )
    return items


def _parse_skills(lines: list[str]) -> list[SkillGroup]:
    groups: dict[str, list[str]] = {}
    for raw in lines:
        line = _clean(raw)
        if not line:
            continue
        if ":" in line and len(line.split(":", 1)[0]) < 40:
            category, rest = (p.strip() for p in line.split(":", 1))
        else:
            category, rest = "Skills", line
        items = [t.strip() for t in re.split(r"[,•·]", rest) if t.strip()]
        if items:
            groups.setdefault(category, []).extend(items)
    return [SkillGroup(category=c, items=items) for c, items in groups.items()]


def _parse_named(lines: list[str]) -> list[NamedItem]:
    items: list[NamedItem] = []
    for raw in lines:
        line = _clean(raw)
        if not line:
            continue
        date = None
        year_m = None
        paren = re.search(r"\(([^)]*)\)\s*$", line)
        detail = None
        if paren:
            inside = paren.group(1)
            years = _YEAR_RE.findall(inside)
            date = "".join(years) if years else None
            # findall returns decade groups; extract the full year instead:
            full = _YEAR_RE.search(inside)
            date = full.group(0) if full else None
            year_m = full
            detail = inside if not year_m else re.sub(r"[, ]*(19|20)\d{2}.*$", "", inside).strip(", ") or None
            line = line[: paren.start()].strip()
        if not detail:
            m2 = _HEAD_TAIL_RE.match(line)
            if m2:
                detail = m2.group("tail").strip()
                line = m2.group("head").strip()
                full = _YEAR_RE.search(detail)
                if full:
                    date = full.group(0)
            else:
                full = _YEAR_RE.search(line)
                if full:
                    date = full.group(0)
        items.append(NamedItem(name=line, detail=detail, date=date))
    return items


def extract_heuristic(text: str) -> PortfolioOut:
    """Structure resume text offline. Extractive only — never invents."""
    lines = text.splitlines()
    header, sections = _split_sections(lines)
    name, headline, contact = _parse_contact_header(header)

    about_lines = [_clean(l) for l in sections.get("about", []) if _clean(l)]
    about = " ".join(about_lines) or None

    return PortfolioOut(
        name=name,
        headline=headline,
        about=about,
        contact=contact,
        experience=_parse_experience(sections.get("experience", [])),
        education=_parse_education(sections.get("education", [])),
        projects=_parse_projects(sections.get("projects", [])),
        skills=_parse_skills(sections.get("skills", [])),
        certifications=_parse_named(sections.get("certifications", [])),
        achievements=_parse_named(sections.get("achievements", [])),
    )
