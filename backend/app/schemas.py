"""Pydantic v2 contract between backend and frontend.

Field names match frontend/src/lib/types.ts exactly (camelCase) so responses
need no translation layer. Every field is optional / empty by default:
extraction must only ever return what is actually in the resume.
"""

from pydantic import BaseModel, ConfigDict, Field


class LinkItem(BaseModel):
    label: str
    url: str | None = None


class Contact(BaseModel):
    email: str | None = None
    phone: str | None = None
    location: str | None = None
    links: list[LinkItem] = Field(default_factory=list)


class SkillGroup(BaseModel):
    category: str
    items: list[str] = Field(default_factory=list)


class ExperienceItem(BaseModel):
    role: str | None = None
    company: str | None = None
    location: str | None = None
    startDate: str | None = None
    endDate: str | None = None
    description: str | None = None
    bullets: list[str] = Field(default_factory=list)


class EducationItem(BaseModel):
    degree: str | None = None
    institution: str | None = None
    field: str | None = None
    startDate: str | None = None
    endDate: str | None = None
    description: str | None = None


class ProjectItem(BaseModel):
    name: str | None = None
    description: str | None = None
    technologies: list[str] = Field(default_factory=list)
    links: list[LinkItem] = Field(default_factory=list)


class NamedItem(BaseModel):
    """Certification or achievement."""

    name: str
    detail: str | None = None
    date: str | None = None


class PortfolioOut(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    name: str | None = None
    headline: str | None = None
    about: str | None = None
    contact: Contact = Field(default_factory=Contact)
    skills: list[SkillGroup] = Field(default_factory=list)
    experience: list[ExperienceItem] = Field(default_factory=list)
    education: list[EducationItem] = Field(default_factory=list)
    projects: list[ProjectItem] = Field(default_factory=list)
    certifications: list[NamedItem] = Field(default_factory=list)
    achievements: list[NamedItem] = Field(default_factory=list)


class ErrorOut(BaseModel):
    code: str
    message: str


class HealthOut(BaseModel):
    status: str = "ok"
    llmEnabled: bool = False
