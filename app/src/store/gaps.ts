import type { AuditChange, Config, Cycle, GapWhy, PathKey, PlanStep, Snapshot, AnswerStatus, Impact, Code } from '../types'
import type { Pair } from './criteriaTypes'
import { assigneeOf, departmentOf, effective, effectiveImpact, itemScore, master, resolveDept, sortIds, codePoints } from './scoring'

/* The gap register (SOP activities 11.0 to 16.0). A gap is a requirement answered Partial or No on an approved code; it is
 * worked out from the answers and never typed in. What people add is the action: what will change, who owns it, by when, and
 * the proof that it was done. One record per requirement, kept under the cycle in which the gap was found. While it is open
 * it follows the requirement into the next cycles, so work agreed in one cycle is not lost when the next one starts; a cycle
 * started as a clean page (`fresh`) shows only its own, and the earlier ones stay with the cycle they belong to.
 * The records sit in their own file beside the tool's data and are read only by the pages that show them. */
export type GapStatus = 'open' | 'planned' | 'progress' | 'closed' | 'dropped'
export type GapCause = 'policy' | 'system' | 'data' | 'people' | 'resources' | 'external'
export type GapRemedy = 'quick' | 'procedure' | 'development' | 'project' | 'dependency'
export type GapDecision = 'needed' | 'accepted' | 'more'
export type Effort = 'S' | 'M' | 'L'
export type PlanText = 'title' | 'action' | 'measure'
export interface GapRecord {
  status: GapStatus; action: string
  /** who carries it out: a department and a named person in it (typed, because focal points do not sign in) */
  dept: string | null; owner: string; due: string
  cause?: GapCause | null; remedy?: GapRemedy | null; priority?: 1 | 2 | 3 | null
  /** a management decision is asked for, was given, or more evidence was asked for */
  decision?: GapDecision | null
  /** the proof the action was completed (needed to close), or the reason it is not pursued */
  proof?: { title: string; url: string } | null; reason?: string; note?: string
  /** why the answer is Partial or No, when it was set here and not on the answer itself */ why?: GapWhy | null
  /** the enhancement plan this gap belongs to (the id of the plan's own record), and the size of the work */ plan?: string | null; effort?: Effort | null
  /** only on a plan's own record: its name and success measure, and which of its texts are still the drafted ones (shown in the reader's language) */
  title?: string; measure?: string; auto?: PlanText[]; path?: PathKey; steps?: PlanStep[]
  at: string; by: string; createdAt: string
}
/** `<cycle>/<code>#<requirement>` -> record */
export interface GapsFile { updatedAt: string; items: Record<string, GapRecord> }
export const emptyGaps = (): GapsFile => ({ updatedAt: '', items: {} })
export const gapId = (cy: string, code: string, n: number | string) => `${cy}/${code}#${n}`
export const gapKey = (code: string, n: number | string) => `${code}#${n}`

export const CAUSE: Record<GapCause, Pair> = { policy: ['السياسة أو الإجراء', 'Policy or procedure'], system: ['النظام أو التطبيق', 'System or application'], data: ['البيانات والتكامل', 'Data and integration'], people: ['الأفراد والمهارات والثقافة', 'People, skills and culture'], resources: ['الموارد والطاقة الاستيعابية', 'Resources and capacity'], external: ['الاعتماد على جهة خارجية', 'External dependency'] }
export const REMEDY: Record<GapRemedy, Pair> = { quick: ['مكسب سريع', 'Quick win'], procedure: ['تعديل إجراء', 'Procedure change'], development: ['تطوير نظام', 'Development'], project: ['مشروع', 'Project'], dependency: ['اعتماد على جهة أخرى', 'Dependency'] }
export const DECISION: Record<GapDecision, Pair> = { needed: ['يحتاج قرار الإدارة', 'Management decision needed'], accepted: ['وافقت الإدارة', 'Accepted by management'], more: ['طُلبت أدلة إضافية', 'More evidence requested'] }
export const GSTATUS: Record<GapStatus, Pair> = { open: ['بلا إجراء', 'No action yet'], planned: ['مخطط له', 'Planned'], progress: ['قيد التنفيذ', 'In progress'], closed: ['مغلق', 'Closed'], dropped: ['لن يُنفّذ', 'Not pursued'] }
export const WHY: Record<GapWhy, Pair> = { proof: ['مُنفّذ والدليل ناقص', 'Done, proof missing'], weak: ['الدليل ضعيف أو قديم', 'Proof weak or old'], partly: ['مُنفّذ جزئيًا', 'Partly done'], none: ['غير مُنفّذ', 'Not done'] }
export const WHYS = Object.keys(WHY) as GapWhy[]
/** A Partial answer cannot be "not done at all". */
export const whysFor = (s?: AnswerStatus | null): GapWhy[] => s === 'no' ? WHYS : s === 'partial' ? WHYS.filter(w => w !== 'none') : []
export const EFFORT: Record<Effort, Pair> = { S: ['صغير (حتى شهر)', 'Small (up to a month)'], M: ['متوسط (حتى ربع سنة)', 'Medium (up to a quarter)'], L: ['كبير (أكثر من ربع سنة)', 'Large (over a quarter)'] }
export const LIVE: GapStatus[] = ['open', 'planned', 'progress']

export interface GapRow {
  key: string; code: Code; n: number; answer: AnswerStatus | null; note: string; impact: Impact | 'none'
  /** impact points of the requirement not earned today */
  lost: number; dept: string | null; assignee: string | null
  /** why the answer is Partial or No */ why: GapWhy | null
  rec: GapRecord | null; /** where the record is kept, or would be created */ id: string; status: GapStatus; late: boolean
  /** the record was opened in this earlier cycle */ from: Cycle | null
  /** closed or found in an earlier cycle and back again */ again: boolean
  /** the approved answer of this cycle is no longer Partial or No */ fixed: boolean
  /** the code is not approved in this cycle, so the gap is not measured yet */ pending: boolean
}
export const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const isGap = (s?: AnswerStatus | null) => s === 'no' || s === 'partial'

/** Every gap of the cycle, with its action. Open actions from earlier cycles (testing cycles left out) are listed too, unless the cycle was started as a clean page. */
export function gapRows(snap: Snapshot, cy: string, file: GapsFile | null): GapRow[] {
  const cfg = snap.config; const at = cfg.cycles.find(c => c.id === cy); const items = file?.items || {}; const today = todayISO()
  const earlier = at && !at.fresh ? cfg.cycles.filter(c => c.id !== cy && !c.test && c.start < at.start).sort((a, b) => b.start.localeCompare(a.start)) : []
  const out: GapRow[] = []
  for (const code of master.codes) {
    const e = effective(snap, cy, code.id); const ok = e.state === 'approved'; const impact = effectiveImpact(code, cfg); const pts = codePoints(cfg, impact); const cd = departmentOf(snap, cy, code.id); let before: ReturnType<typeof effective>[] | null = null
    for (const r of code.requirements) {
      const it = e.answer?.items[String(r.n)]; const now = ok && isGap(it?.status); const key = gapKey(code.id, r.n)
      const own = items[gapId(cy, code.id, r.n)] || null
      let rec = own, from: Cycle | null = null, old = false
      for (const c of earlier) { const x = items[gapId(c.id, code.id, r.n)]; if (!x) continue; old = true; if (!own && LIVE.includes(x.status) && (x.action || x.owner || x.due || x.note || x.decision)) { rec = x; from = c } break }
      if (!now && !rec) continue
      if (now && !old && earlier.length) { before = before || earlier.map(c => effective(snap, c.id, code.id)); old = before.some(b => b.state === 'approved' && isGap(b.answer?.items[String(r.n)]?.status)) }
      const status = rec?.status || 'open'; const fixed = ok && !now
      out.push({ key, code, n: r.n, answer: it?.status ?? null, note: it?.note || '', impact, lost: now ? pts * (100 - (itemScore(it!.status, cfg) ?? 0)) / 100 : 0, dept: resolveDept(cfg, rec?.dept) || resolveDept(cfg, it?.departmentId) || cd, assignee: assigneeOf(code.id, cy, cfg),
        why: rec?.why || it?.why || null, rec, id: from ? gapId(from.id, code.id, r.n) : gapId(cy, code.id, r.n), status, late: !!rec && !fixed && LIVE.includes(status) && !!rec.due && rec.due < today, from, again: now && !from && old, fixed, pending: !ok })
    }
  }
  return out.sort((a, b) => b.lost - a.lost || sortIds(a.code.id, b.code.id) || a.n - b.n)
}
export interface GapTotals { all: number; lost: number; open: number; acting: number; late: number; closed: number; dropped: number; fixed: number; decisions: number; /** points of the gaps that nobody has an action for */ openLost: number }
export function gapTotals(rows: GapRow[]): GapTotals {
  const g: GapTotals = { all: rows.length, lost: 0, open: 0, acting: 0, late: 0, closed: 0, dropped: 0, fixed: 0, decisions: 0, openLost: 0 }
  for (const r of rows) { g.lost += r.lost; if (r.fixed) { g.fixed++; continue } if (r.status === 'open') { g.open++; g.openLost += r.lost } else if (r.status === 'closed') g.closed++; else if (r.status === 'dropped') g.dropped++; else g.acting++
    if (r.late) g.late++; if (r.rec?.decision === 'needed' && LIVE.includes(r.status)) g.decisions++ }
  return g
}
/** What a record still misses for the status it is given; empty when it can be saved. */
export type GapNeed = 'action' | 'owner' | 'due' | 'proof' | 'reason'
export function gapNeeds(r: Pick<GapRecord, 'status' | 'action' | 'owner' | 'due' | 'proof' | 'reason'>): GapNeed[] {
  const n: GapNeed[] = []; if (r.status === 'planned' || r.status === 'progress' || r.status === 'closed') { if (!r.action.trim()) n.push('action'); if (!r.owner.trim()) n.push('owner'); if (!r.due) n.push('due') }
  if (r.status === 'closed' && !r.proof?.url) n.push('proof'); if (r.status === 'dropped' && !r.reason?.trim()) n.push('reason'); return n
}
/** Adds changed records to the shared file. A record somebody else saved after it was opened here is kept and reported back. */
export function mergeGaps(disk: GapsFile | null, patch: Record<string, GapRecord>, base: Record<string, string>, now: string): { file: GapsFile; clash: string[] } {
  const items = { ...(disk?.items || {}) }; const clash: string[] = []
  for (const [id, r] of Object.entries(patch)) { if ((items[id]?.at || '') !== (base[id] || '')) clash.push(id); else items[id] = r }
  return { file: { updatedAt: now, items }, clash }
}
/** The differences for the change log. */
export function diffGaps(cfg: Config, before: Record<string, GapRecord | undefined>, patch: Record<string, GapRecord>): AuditChange[] {
  const out: AuditChange[] = []; const dn = (id?: string | null) => cfg.departments.find(d => d.id === id)?.name_ar
  for (const [id, y] of Object.entries(patch)) { const x = before[id]; const i = id.indexOf('/'); const cy = id.slice(0, i), isPlan = id.slice(i + 1).startsWith('plan:'), on = isPlan ? 'g:' + (y.title || x?.title || '') : 'c:' + id.slice(i + 1)
    const add = (f: string, a?: string | null, b?: string | null, k?: string) => { if ((a || '') !== (b || '')) out.push({ f, on, from: a || null, to: b || null, cy, ...(k ? { k } : {}), ...(k === 'dept' ? { fl: dn(a), tl: dn(b) } : {}) }) }
    /* the details of a plan are written once, on the plan; its gaps only say that they joined it */
    const pt = (r?: GapRecord) => r?.plan ? patch[r.plan]?.title || before[r.plan]?.title || '' : ''
    add('gap.why', x?.why, y.why, 'gap'); add('gap.plan', pt(x), pt(y)); if (!isPlan && ((y.plan && patch[y.plan]) || (x?.plan && patch[x.plan]))) { add('gap.status', x?.status || 'open', y.status, 'gap'); continue }
    add('gap.path', x?.path, y.path, 'gap')
    if (y.steps) { const line = (ss?: PlanStep[]) => (ss || []).map(s => `${s.name[0]} ${s.due}`).join(' · '); const xs = x?.steps; if (!xs || line(xs) !== line(y.steps)) add('gap.steps', line(xs), line(y.steps))
      y.steps.forEach((s, k) => { const o = xs?.[k]; if (!!s.done !== !!o?.done) add('gap.step', s.done ? '' : s.name[0], s.done ? s.name[0] : '') }) }
    add('gap.effort', x?.effort, y.effort, 'gap'); add('gap.measure', x?.measure, y.measure)
    add('gap.status', x?.status || 'open', y.status, 'gap'); add('gap.action', x?.action, y.action); if (x) add('gap.dept', x.dept, y.dept, 'dept'); add('gap.owner', x?.owner, y.owner); add('gap.due', x?.due, y.due); add('gap.cause', x?.cause, y.cause, 'gap'); add('gap.remedy', x?.remedy, y.remedy, 'gap')
    add('gap.priority', x?.priority ? String(x.priority) : '', y.priority ? String(y.priority) : ''); add('gap.decision', x?.decision, y.decision, 'gap'); add('gap.proof', x?.proof ? `${x.proof.title} — ${x.proof.url}` : '', y.proof ? `${y.proof.title} — ${y.proof.url}` : ''); add('gap.reason', x?.reason, y.reason); add('gap.note', x?.note, y.note) }
  return out
}
