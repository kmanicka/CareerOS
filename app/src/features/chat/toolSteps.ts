import { usedTool, usingTool } from './copy'

/** What the status line says while a tool runs in a Claude-written turn (#335): what it looks at, in plain words. */
const LOOKS_AT: Record<string, string> = {
  profileStatus: 'your profile',
  listFacts: 'your facts',
  skillMap: 'your skills',
  gapsAcrossJobs: 'your jobs',
  listJobs: 'your jobs',
  shortlist: 'your jobs',
  firstWeekPlan: 'your first week',
  privacyFacts: 'what stays private',
  readResume: 'your resume',
  readLink: 'the link',
  readPosting: 'the job',
  batchRead: 'the jobs',
  suggestRoles: 'roles that fit',
  setDirection: 'what you want next',
  writeLinkedInEdits: 'your LinkedIn',
  getJob: 'the job',
  getFitRead: 'the fit read',
  assessFit: 'the fit',
  writeResume: 'your resume',
  listContacts: 'your contacts',
  recruiterFlags: 'your dates',
  explainLine: 'that line'
}

export const toolStep = (name: string): string => usingTool(LOOKS_AT[name] ?? 'your facts')
/** The same step once done, for the trail (#517). */
export const toolDone = (name: string): string => usedTool(LOOKS_AT[name] ?? 'your facts')
