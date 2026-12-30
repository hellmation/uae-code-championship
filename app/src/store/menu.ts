import { t } from '../i18n'
import type { Config, Lang } from '../types'

/* The sections an administrator can hide from the menu. The choice is one list for everyone, kept with the other settings.
 * Hiding takes a section out of the menu, the follow-up tabs and the search; its page, its data and links to it stay as they are. */
export const MENU_GROUPS = [
  ['guidance', ['intro', 'sop', 'guide', 'ready']],
  ['work', ['browse', 'gaps', 'notes']],
  ['insights', ['dashboard', 'brief', 'fulfil', 'evidence', 'focal', 'standings']],
  ['administration', ['mapping']],
] as const
/** Always in the menu: without them nobody could do the work or bring a hidden section back. */
export const MENU_FIXED = ['home', 'my', 'review', 'cycles', 'admin'] as const
export type MenuPage = typeof MENU_GROUPS[number][1][number]
const LABEL = { home: 'home', my: 'myWork', review: 'review', cycles: 'cycles', admin: 'admin', intro: 'intro', sop: 'sop', guide: 'guide', ready: 'ready', browse: 'browse', gaps: 'gapActions', notes: 'notes', dashboard: 'dashboard', brief: 'brief', fulfil: 'fulfilment', evidence: 'evArchive', focal: 'evArchiveFocal', standings: 'standings', mapping: 'mapping' } as const
export const menuName = (page: string, lang: Lang): string => page in LABEL ? t(lang, LABEL[page as keyof typeof LABEL]) : page
const CAN_HIDE = new Set<string>(MENU_GROUPS.flatMap(g => g[1]))
/** The hidden sections. Anything that must stay visible is ignored, whatever the file says. */
export const hiddenPages = (cfg: Config): Set<string> => new Set((Array.isArray(cfg.settings.hiddenPages) ? cfg.settings.hiddenPages : []).filter(p => CAN_HIDE.has(p)))
