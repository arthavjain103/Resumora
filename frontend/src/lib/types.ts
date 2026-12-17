// The contract between backend and frontend.
// Every field is optional / empty by default — the backend must never
// invent data, so the UI has to handle missing values gracefully.

export interface ContactLink {
  label: string
  url: string
}

export interface Contact {
  email: string | null
  phone: string | null
  location: string | null
  links: ContactLink[]
}

export interface SkillGroup {
  category: string
  items: string[]
}

export interface ExperienceItem {
  role: string | null
  company: string | null
  location: string | null
  startDate: string | null
  endDate: string | null
  description: string | null
  bullets: string[]
}

export interface EducationItem {
  degree: string | null
  institution: string | null
  field: string | null
  startDate: string | null
  endDate: string | null
  description: string | null
}

export interface ProjectItem {
  name: string | null
  description: string | null
  technologies: string[]
  links: ContactLink[]
}

export interface NamedItem {
  name: string
  detail: string | null
  date: string | null
}

export interface Portfolio {
  name: string | null
  headline: string | null
  about: string | null
  contact: Contact
  skills: SkillGroup[]
  experience: ExperienceItem[]
  education: EducationItem[]
  projects: ProjectItem[]
  certifications: NamedItem[]
  achievements: NamedItem[]
}
