import type { AnswersFile, AuditEntry, Config, Cycle, PersonalNote, Snapshot } from '../types'
import { freezeAssignments } from './scoring'
import { intakeSig, type IntakeShared } from './intake'

/* Moving the whole team from one cycle to the next. Answers, reviews and evidence verdicts already belong to a cycle; what
 * does not follow by itself is who evaluates each code (assignments made by hand belong to the cycle they were made in),
 * the decisions on the focal points' files, and the cycle each person has open. startCycle settles all of it in one save.
 * `fresh` is a clean page: only the distribution of the codes comes along, whatever `carry` and `files` say. */
export interface StartOptions { from: string | null; people: boolean; fresh: boolean; carry: boolean; files: FilesChoice; test: boolean }
/** What happens to the files already in the evidence folders: list only new ones, list all and review them again, or keep the decisions made. */
export type FilesChoice = 'new' | 'again' | 'keep'

export const currentCycle = (cfg: Config): Cycle | null => cfg.cycles.find(c => c.id === cfg.currentCycleId) || null
/** The cycle before this one: the one its answers are carried from, else the latest one that began before it, else any other. */
export function cycleBefore(cfg: Config, id: string): Cycle | null {
  const c = cfg.cycles.find(x => x.id === id); const rest = cfg.cycles.filter(x => x.id !== id).sort((a, b) => b.start.localeCompare(a.start))
  return rest.find(x => x.id === c?.prefillFrom) || rest.find(x => !c || after(cfg, c, x)) || rest[0] || null
}
/** Later by its dates, or added later when both cover the same time. */
const after = (cfg: Config, a: Cycle, b: Cycle) => a.start > b.start || (a.start === b.start && cfg.cycles.indexOf(a) > cfg.cycles.indexOf(b))
/** What the administrator still has to settle: a newer cycle the team is not working in yet, or a current cycle that was never set up although an earlier one was used. */
export function cycleToStart(cfg: Config, today = new Date().toISOString().slice(0, 10)): Cycle | null {
  const cur = currentCycle(cfg); if (cfg.cycles.length < 2 || !cur) return null
  const newer = cfg.cycles.filter(c => c.id !== cur.id && !c.startedAt && !c.test && c.status !== 'closed' && after(cfg, c, cur) && c.start <= today).sort((a, b) => b.start.localeCompare(a.start))[0]
  if (newer) return newer
  const prev = cycleBefore(cfg, cur.id)
  return !cur.startedAt && cur.status !== 'closed' && prev && after(cfg, cur, prev) && !cfg.overrides[cur.id] && Object.keys(cfg.overrides[prev.id] || {}).length ? cur : null
}
export function cycleUse(snap: Snapshot, id: string): { codes: number; people: number } {
  const codes = new Set<string>(); let people = 0
  for (const f of Object.values(snap.answers)) { const k = Object.keys(f.cycles?.[id] || {}); if (k.length) people++; k.forEach(c => codes.add(c)) }
  return { codes: codes.size, people }
}
/** Assignments made by hand in one cycle that the other does not have. */
export const missingPeople = (cfg: Config, from: string | null, to: string) => from ? Object.keys(cfg.overrides[from] || {}).filter(c => !cfg.overrides[to]?.[c]).length : 0

export function startCycle(cfg: Config, id: string, opt: StartOptions, now: string): Config {
  const o: StartOptions = opt.fresh ? { ...opt, carry: false, files: 'new' } : opt
  const n = JSON.parse(JSON.stringify(cfg)) as Config; const c = n.cycles.find(x => x.id === id)!; const src = o.from ? n.cycles.find(x => x.id === o.from) : undefined
  // what is already assigned in the new cycle wins over what is copied
  n.overrides[id] = { ...(o.people && src ? n.overrides[src.id] : {}), ...(n.overrides[id] || {}) }
  c.prefillFrom = o.carry && src ? src.id : null
  const at = c.startedAt || now   // settings changed after the start still count from the start
  if (o.files === 'keep') delete c.intakeSince; else c.intakeSince = c.intakeSince || at
  if (o.files === 'new') c.filesFrom = c.filesFrom || at; else delete c.filesFrom
  if (o.fresh) c.fresh = true; else delete c.fresh
  if (c.status === 'closed') delete c.assignments
  if (c.status !== 'review') c.status = 'open'
  c.startedAt = at; delete c.test; n.currentCycleId = id
  if (o.test && src) { if (src.status !== 'closed') src.assignments = freezeAssignments(src.id, cfg); src.status = 'closed'; src.test = true } else if (src) delete src.test
  return n
}
/** The time span whose files a cycle lists; null when it lists everything in the folders. */
export interface FilesSpan { from: string; to: string }
export function filesSpan(cfg: Config, id: string | null): FilesSpan | null {
  const c = cfg.cycles.find(x => x.id === id); if (!c) return null; const from = c.filesFrom || ''
  const to = cfg.cycles.filter(x => x.id !== id && x.filesFrom && x.filesFrom > (from || c.startedAt || '') && after(cfg, x, c)).map(x => x.filesFrom as string).sort()[0] || ''
  return from || to ? { from, to } : null
}
/** Does a file belong to the span? `seen` is when it was first noticed: '' for a file already there at the folder's first reading (`firstAt`), undefined when not recorded yet. */
export function inSpan(sp: FilesSpan | null, seen: string | undefined, firstAt: string): boolean {
  if (!sp || seen === undefined) return true
  return (seen || firstAt) >= sp.from && (!sp.to || !seen || seen < sp.to)
}
/** A decision taken inside the span also brings an older file into the cycle. */
export const decidedIn = (sp: FilesSpan | null, at: string) => !sp || (at >= sp.from && (!sp.to || at < sp.to))
/** The focal points' files and the decisions on them, as one cycle sees them. */
export function intakeFor(v: IntakeShared | null, cfg: Config | undefined, id: string | null): IntakeShared | null {
  const c = cfg?.cycles.find(x => x.id === id); if (!v || !cfg || !c) return v
  const sp = filesSpan(cfg, id); const since = c.intakeSince; if (!sp && !since) return v
  const codes = Object.fromEntries(Object.entries(v.intake.codes).map(([k, l]) => [k, l.filter(x => (!since || x.at >= since) && (!sp?.to || x.at < sp.to))] as const).filter(x => x[1].length))
  const focal = v.focal && sp ? { ...v.focal, files: v.focal.files.filter(f => inSpan(sp, f.seen || '', v.focal!.firstAt || v.focal!.at) || (f.codeId && codes[f.codeId]?.some(x => intakeSig(x) === intakeSig(f)))) } : v.focal
  return { ...v, focal, intake: { ...v.intake, codes } }
}

/* What is recorded without naming a cycle (older private notes, most lines of the change log) belongs to the cycle the team
 * was working in at that moment. Nothing stored is changed: the cycle is worked out when it is read. */
export function cycleClock(cfg: Config): (at: string) => string {
  const started = cfg.cycles.filter(c => c.startedAt).sort((a, b) => a.startedAt!.localeCompare(b.startedAt!))
  const todo = cycleToStart(cfg); const cur = currentCycle(cfg)?.id || cfg.cycles[0]?.id || ''
  const before = (id: string) => { const c = cfg.cycles.find(x => x.id === id)!; const b = cycleBefore(cfg, id); return b && after(cfg, c, b) ? b.id : id }
  const first = started.length ? before(started[0].id) : todo && todo.id === cur ? before(cur) : cur
  return at => { let id = first; for (const c of started) if (c.startedAt! <= at) id = c.id; return id }
}
export const noteKey = (cy: string, code: string) => `${cy}/${code}`
/** One person's private notes of a cycle, by code. */
export function notesOf(cfg: Config, file: AnswersFile | null | undefined, cy: string): Record<string, PersonalNote> {
  const own: Record<string, PersonalNote> = {}, older: Record<string, PersonalNote> = {}; const at = cycleClock(cfg)
  for (const [k, n] of Object.entries(file?.notes || {})) { const i = k.lastIndexOf('/'); if (i < 0) { if (at(n.updatedAt || '') === cy) older[k] = n } else if (k.slice(0, i) === cy) own[k.slice(i + 1)] = n }
  return { ...older, ...own }
}
/** The change log as one cycle sees it. The assignments copied when a cycle is started are the start itself, not changes made in it. */
export function auditOf(cfg: Config, log: AuditEntry[], cy: string): AuditEntry[] {
  if (cfg.cycles.length < 2) return log
  const at = cycleClock(cfg); const ids = new Set(cfg.cycles.map(c => c.id)); const out: AuditEntry[] = []
  for (const e of log) {
    const t = e.target || ''; const i = t.indexOf('/'); const named = i > 0 && ids.has(t.slice(0, i)) ? t.slice(0, i) : ''; const base = named || at(e.at)
    if (!e.changes?.length) { if (base === cy) out.push(e); continue }
    const start = e.action === 'config' && t.startsWith('start ')
    const ch = e.changes.filter(c => (c.cy || base) === cy && !(start && c.f === 'code.assignee'))
    if (ch.length) out.push(ch.length === e.changes.length ? e : { ...e, changes: ch })
  }
  return out
}
