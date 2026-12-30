import type { Config, GapWhy, PathKey, PlanStep } from '../types'
import { critType, type Pair } from './criteriaTypes'
import { PATH_REMEDY, effortTo, makeSteps, suggestPath } from './paths'
import { LIVE, todayISO, type Effort, type GapRecord, type GapRow, type GapsFile, type PlanText } from './gaps'
import { criteriaOf, partnerName, partnersOf, sortIds, subById } from './scoring'

/* Enhancement plans (SOP activities 11.0 and 12.0). A plan is one action for gaps that belong together. The tool drafts it by
 * fixed rules from what the evaluators recorded, and a person corrects and approves it; a draft is worked out and never stored.
 *  - An evidence gap (the work exists, its proof is missing, weak or old) is grouped by department and type of evidence.
 *  - A service gap (partly done or not done) is grouped by department and sub-pillar, because there the work itself must change.
 *  - A gap with no recorded reason goes into no plan: nobody could say what the plan should change.
 * An approved plan is one more record in the gap register's file, under `<cycle>/plan:<department>|<group>|<kind>`, and each of
 * its gaps names it. So a plan and its gaps are saved together, and an older copy of the tool keeps records it does not know. */
export type PlanKind = 'evidence' | 'service'
export const KIND: Record<PlanKind, Pair> = { evidence: ['فجوة أدلة', 'Evidence gap'], service: ['فجوة خدمة', 'Service gap'] }
export const kindOfWhy = (w: GapWhy): PlanKind => w === 'proof' || w === 'weak' ? 'evidence' : 'service'
/** the type of evidence that suits a requirement, from its monitoring criterion */
export const typeOf = (r: Pick<GapRow, 'code' | 'n'>) => criteriaOf(r.code, r.code.requirements.findIndex(x => x.n === r.n)).map(c => critType(r.code.id, c.n)).find(Boolean) || null

export interface Plan {
  id: string; kind: PlanKind; dept: string | null; /** a type of evidence, or a sub-pillar */ group: string
  /** null while it is only a draft */ rec: GapRecord | null
  rows: GapRow[]; /** gaps found since the plan was approved that belong to the same group */ extra: GapRow[]
  points: number; done: number; state: 'draft' | 'running' | 'done'
  path: PathKey; /** empty for a draft */ steps: PlanStep[]; /** the step being worked on */ now: number; /** that step's date has passed */ late: boolean; /** that step is due within a week */ soon: boolean
}
const planId = (cy: string, dept: string | null, group: string, kind: PlanKind) => `${cy}/plan:${dept || '_'}|${group || '_'}|${kind}`
const parse = (id: string) => { const m = /^(.*?)\/plan:([^|]*)\|([^|]*)\|(evidence|service)$/.exec(id); return m ? { cy: m[1], dept: m[2] === '_' ? null : m[2], group: m[3] === '_' ? '' : m[3], kind: m[4] as PlanKind } : null }
const pts = (rows: GapRow[]) => rows.reduce((s, r) => s + r.lost, 0)
export const isSettled = (r: GapRow) => r.fixed || !LIVE.includes(r.status)

export function buildPlans(rows: GapRow[], file: GapsFile | null, cy: string, cfg: Config): { plans: Plan[]; /** gaps nobody gave a reason for */ unknown: GapRow[] } {
  const items = file?.items || {}; const today = todayISO(); const byPlan = new Map<string, GapRow[]>(), free = new Map<string, GapRow[]>(); const unknown: GapRow[] = []
  const put = (m: Map<string, GapRow[]>, k: string, r: GapRow) => { const a = m.get(k); if (a) a.push(r); else m.set(k, [r]) }
  for (const r of rows) {
    const p = r.rec?.plan; if (p && items[p] && items[p].status !== 'dropped' && parse(p)) { put(byPlan, p, r); continue }
    if (r.fixed || r.pending || r.status !== 'open' || r.rec?.action) continue   // answered since, not measured, or already handled on its own
    if (!r.why) { unknown.push(r); continue }
    const k = kindOfWhy(r.why); put(free, planId(cy, r.dept, k === 'evidence' ? typeOf(r)?.[0] || '' : r.code.sub, k), r)
  }
  const week = (() => { const d = new Date(); d.setDate(d.getDate() + 7); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
  const mk = (id: string, rec: GapRecord | null, xs: GapRow[], extra: GapRow[]): Plan => { const { dept, group, kind } = parse(id)!; const done = xs.filter(isSettled).length; const state = !rec ? 'draft' as const : done === xs.length ? 'done' as const : 'running' as const
    const path = rec?.path || suggestPath(kind, xs.map(r => typeOf(r)?.[0] || '')); const steps = !rec ? [] : rec.steps?.length ? rec.steps : makeSteps(cfg, path, rec.createdAt.slice(0, 10), rec.due)   // approved before plans had steps
    const open = steps.findIndex(s => !s.done); const now = open < 0 ? steps.length - 1 : open; const due = state === 'running' ? steps[now]?.due || '' : ''
    return { id, kind, dept, group, rec, rows: [...xs].sort((a, b) => sortIds(a.code.id, b.code.id) || a.n - b.n), extra, points: pts(xs), done, state, path, steps, now, late: !!due && due < today, soon: !!due && due >= today && due <= week } }
  const plans = [...byPlan].map(([id, xs]) => { const extra = free.get(id) || []; free.delete(id); return mk(id, items[id], xs, extra) })
  for (const [id, xs] of free) plans.push(mk(id, null, xs, []))
  return { plans: plans.sort((a, b) => b.points - a.points || b.rows.length - a.rows.length || a.id.localeCompare(b.id)), unknown }
}

/* ---------- the drafted content ---------- */
export const groupName = (p: Pick<Plan, 'kind' | 'group' | 'rows'>, lang: 'ar' | 'en'): string => { const i = lang === 'ar' ? 0 : 1
  if (p.kind === 'service') { const s = subById.get(p.group); return s ? `${s.id} ${(i ? s.name_en : s.name_ar) || s.name_ar}` : p.group }
  const t = p.rows.map(typeOf).find(x => x?.[0] === p.group); return t ? t[1].name[i] : ['أدلة متنوعة', 'Other evidence'][i] }
export function draftText(p: Pick<Plan, 'kind' | 'group' | 'rows'>, lang: 'ar' | 'en'): Record<PlanText, string> {
  const i = lang === 'ar' ? 0 : 1; const has = (w: GapWhy) => p.rows.some(r => r.why === w); const t = p.rows.map(typeOf).find(x => x?.[0] === p.group); const best = t ? t[1].best[i] : ['دليل يطابق معيار الرصد', 'Evidence that matches the monitoring criterion'][i]
  const action = p.kind === 'evidence'
    ? has('proof') && has('weak') ? [`استكمال الأدلة الناقصة واستبدال الضعيفة أو القديمة. المطلوب: ${best}.`, `Supply the missing evidence and replace what is weak or old. Needed: ${best}.`]
      : has('weak') ? [`استبدال الدليل الحالي لأنه ضعيف أو قديم. المطلوب: ${best}.`, `Replace the current evidence, which is weak or old. Needed: ${best}.`] : [`تقديم ما يثبت العمل القائم. المطلوب: ${best}.`, `Supply the proof of work that already exists. Needed: ${best}.`]
    : has('none') && has('partly') ? ['تنفيذ أو إكمال ما يطلبه كل متطلب في هذه الخطة، ثم إثباته بالدليل المذكور أمامه.', 'Put in place or complete what each requirement in this plan asks for, then prove it with the evidence listed beside it.']
      : has('none') ? ['تنفيذ ما يطلبه كل متطلب في هذه الخطة، ثم إثباته بالدليل المذكور أمامه.', 'Put in place what each requirement in this plan asks for, then prove it with the evidence listed beside it.'] : ['إكمال ما لم يُنفَّذ بعد في كل متطلب في هذه الخطة، ثم إثباته بالدليل المذكور أمامه.', 'Complete what is not done yet in each requirement of this plan, then prove it with the evidence listed beside it.']
  return { title: (p.kind === 'evidence' ? [`سد فجوات الأدلة: ${groupName(p, lang)}`, `Close the evidence gaps: ${groupName(p, lang)}`] : [`سد فجوات الخدمة: ${groupName(p, lang)}`, `Close the service gaps: ${groupName(p, lang)}`])[i], action: action[i], measure: ['أن تصبح إجابة كل متطلب في الخطة «نعم» بدليل مقبول في التقييم التالي.', 'Every requirement in the plan is answered Yes, with accepted evidence, at the next assessment.'][i] }
}
/** What the plan says, in the reader's language for the texts nobody rewrote. */
export function planText(p: Plan, lang: 'ar' | 'en'): Record<PlanText, string> { const d = draftText(p, lang); if (!p.rec) return d; const own = (k: PlanText) => p.rec!.auto?.includes(k) ? d[k] : p.rec![k] || d[k]; return { title: own('title'), action: own('action'), measure: own('measure') } }

/** SOP supporting reference B5. High: a high-impact code or several requirements (three or more). */
export function priorityOf(rows: GapRow[], effort: Effort): 1 | 2 | 3 {
  const level = rows.length >= 3 || rows.some(r => r.impact === 'high') ? 0 : rows.length === 2 || rows.some(r => r.impact === 'medium') ? 1 : 2
  return ([[1, 1, 2], [1, 2, 3], [2, 3, 3]] as const)[level][['S', 'M', 'L'].indexOf(effort)] as 1 | 2 | 3 }
/** the department's main contact, or its only one */
export function ownerOf(cfg: Config, dept: string | null, lang: 'ar' | 'en'): string { const ps = partnersOf(cfg, dept); const one = ps.find(p => p.lead) || (ps.length === 1 ? ps[0] : null); return one ? partnerName(one, lang) : '' }

/* ---------- saving ---------- */
export interface PlanForm { title: string; action: string; measure: string; owner: string; due: string; priority: 1 | 2 | 3; note: string; path: PathKey; steps: PlanStep[] }
const blank = (at: string, by: string): GapRecord => ({ status: 'open', action: '', dept: null, owner: '', due: '', at, by, createdAt: at })
const out = (o: GapRecord, at: string, by: string): GapRecord => LIVE.includes(o.status) ? { ...o, status: 'open', action: '', owner: '', due: '', remedy: null, priority: null, effort: null, plan: null, at, by } : { ...o, plan: null, at, by }
export type Patch = { patch: Record<string, GapRecord>; seen: Record<string, string> }
/** The plan's record and one for each of its gaps. A value somebody changed on a single gap is kept when the plan changes. */
export function planPatch(p: Plan, rows: GapRow[], f: PlanForm, auto: PlanText[], stored: GapRecord | null, at: string, by: string): Patch {
  const patch: Record<string, GapRecord> = {}, seen: Record<string, string> = {}; const old = p.rec; const status = f.steps.some(x => x.done) ? 'progress' as const : 'planned' as const; const keep = new Set(rows.map(r => r.id))
  const body = { action: f.action.trim(), owner: f.owner.trim(), due: f.due, remedy: PATH_REMEDY[f.path], priority: f.priority, effort: effortTo(f.due) }
  patch[p.id] = { ...(old || blank(at, by)), ...body, path: f.path, steps: f.steps, status, dept: p.dept, title: f.title.trim(), measure: f.measure.trim(), note: f.note.trim(), auto, reason: '', at, by, createdAt: old?.createdAt || at }; seen[p.id] = stored?.at || ''
  for (const r of rows) { const o = r.rec; seen[r.id] = o?.at || ''; if (o && !LIVE.includes(o.status)) { if (o.plan !== p.id) patch[r.id] = { ...o, plan: p.id, at, by }; else delete seen[r.id]; continue }
    const mine = !!o && o.plan === p.id && !!old; const v = <K extends keyof typeof body>(k: K) => (mine && (o![k] ?? null) !== (old![k] ?? null) ? o![k] : body[k]) as (typeof body)[K]
    patch[r.id] = { ...(o || blank(at, by)), action: v('action'), owner: v('owner'), due: v('due'), remedy: v('remedy'), priority: v('priority'), effort: v('effort'), status: o?.status === 'progress' ? 'progress' : status, dept: o?.dept ?? p.dept, plan: p.id, at, by } }
  for (const r of p.rows) if (!keep.has(r.id) && r.rec?.plan === p.id) { patch[r.id] = out(r.rec, at, by); seen[r.id] = r.rec.at }
  return { patch, seen }
}
/** One step finished (or opened again). The first finished step also marks the plan's gaps as in progress. */
export function stepPatch(p: Plan, k: number, done: boolean, at: string, by: string): Patch {
  const steps = p.steps.map((s, i): PlanStep => { if (i !== k) return s; const { done: _d, by: _b, ...rest } = s; return done ? { ...rest, done: at, by } : rest }); const any = steps.some(s => s.done); const patch: Record<string, GapRecord> = { [p.id]: { ...p.rec!, path: p.path, steps, status: any ? 'progress' : 'planned', at, by } }, seen: Record<string, string> = { [p.id]: p.rec!.at }
  if (any) for (const r of p.rows) if (r.rec?.plan === p.id && r.rec.status === 'planned') { patch[r.id] = { ...r.rec, status: 'progress', at, by }; seen[r.id] = r.rec.at }
  return { patch, seen }
}
/** The evaluator's check: the accepted requirements are closed with their proof; when none is left open the plan is complete. */
export function checkPatch(p: Plan, ok: [GapRow, { title: string; url: string }][], at: string, by: string): Patch {
  const patch: Record<string, GapRecord> = {}, seen: Record<string, string> = {}; for (const [r, proof] of ok) if (r.rec) { patch[r.id] = { ...r.rec, status: 'closed', proof, at, by }; seen[r.id] = r.rec.at }
  const all = p.rows.every(r => isSettled(r) || patch[r.id]); patch[p.id] = { ...p.rec!, path: p.path, steps: all ? p.steps.map(s => s.check ? { ...s, done: at, by } : s) : p.steps, status: 'progress', at, by }; seen[p.id] = p.rec!.at
  return { patch, seen }
}
/** Back to a draft: the plan's record is set aside and its open gaps are free again. Closed gaps keep their proof. */
export function unplanPatch(p: Plan, at: string, by: string): Patch {
  const patch: Record<string, GapRecord> = { [p.id]: { ...p.rec!, status: 'dropped', at, by } }, seen: Record<string, string> = { [p.id]: p.rec!.at }
  for (const r of [...p.rows]) if (r.rec?.plan === p.id) { patch[r.id] = out(r.rec, at, by); seen[r.id] = r.rec.at }
  return { patch, seen }
}
export function whyPatch(picks: [GapRow, GapWhy][], at: string, by: string): Patch {
  const patch: Record<string, GapRecord> = {}, seen: Record<string, string> = {}
  for (const [r, why] of picks) { patch[r.id] = { ...(r.rec || blank(at, by)), why, at, by }; seen[r.id] = r.rec?.at || '' }
  return { patch, seen }
}
