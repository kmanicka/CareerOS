// Adapted from Folio (same author), read path only.
// The profile shapes the reader fills in. Only what reading needs: no change lists, no sync results.

export interface MonthYear {
  month?: number // 1-12
  year?: number
}

export interface Intro {
  firstName: string
  lastName: string
  headline: string
  location: string
}

interface Remote {
  /** LinkedIn's id for this entry, when the page shows one. */
  remoteId?: string
  /** The page's own link for this entry, as read. Never opened by CareerOS. */
  editUrl?: string
}

export interface Experience extends Remote {
  title: string
  company: string
  employmentType: string
  location: string
  locationType: string
  start: MonthYear
  end: MonthYear
  current: boolean
  description: string
}

export interface Education extends Remote {
  school: string
  degree: string
  fieldOfStudy: string
  start: MonthYear
  end: MonthYear
  grade: string
  description: string
}

export interface Skill extends Remote {
  name: string
}

export interface Certification extends Remote {
  name: string
  issuer: string
  issued: MonthYear
  expires: MonthYear
  credentialId: string
  credentialUrl: string
}

export interface FolioProfile {
  vanity: string
  url: string
  intro: Intro
  about: string
  experience: Experience[]
  education: Education[]
  skills: Skill[]
  certifications: Certification[]
}

export type ListSection = 'experience' | 'education' | 'skills' | 'certifications'

export function emptyProfile(vanity = '', url = ''): FolioProfile {
  return {
    vanity,
    url,
    intro: { firstName: '', lastName: '', headline: '', location: '' },
    about: '',
    experience: [],
    education: [],
    skills: [],
    certifications: []
  }
}
