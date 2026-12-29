import type { Config, PathKey, PlanStep } from '../types'
import type { Pair } from './criteriaTypes'
import type { Effort, GapRemedy, GapRow } from './gaps'
import { todayISO } from './gaps'
import { DEFAULT_WEEKEND } from './scoring'

/* Ready-made paths: the usual ways a gap is closed, each with its steps and its time. The tool suggests one and spreads the
 * dates over the working days; the last step is always the evaluator's check and is not part of the template. An administrator
 * can change the steps and days in Settings; a plan keeps the steps it was approved with. */
export interface PathDef { name: Pair; days: number; /** [Arabic, English, share of the time] */ steps: [string, string, number][] }
export const PATHS: Record<PathKey, PathDef> = {
  submit: { name: ['تقديم الدليل', 'Submit the evidence'], days: 30, steps: [['جمع الدليل', 'Collect the evidence', 3], ['تقديمه للفريق', 'Submit it to the team', 1]] },
  sop: { name: ['إعداد سياسة أو عملية أو إجراء', 'Create a policy, process or SOP'], days: 60, steps: [['إعداد المسودة', 'Write the draft', 3], ['المراجعة مع الإدارات', 'Review with departments', 2], ['الاعتماد', 'Approval', 1], ['النشر وتدريب الموظفين', 'Publish and train staff', 2], ['التطبيق وجمع أول إثبات', 'Apply it and collect first proof', 2]] },
  digital: { name: ['تغيير نظام أو خدمة رقمية', 'Change a system or digital service'], days: 90, steps: [['تحديد المطلوب', 'Define the need', 1], ['الاتفاق مع تقنية المعلومات', 'Agree with IT', 1], ['التنفيذ', 'Build', 4], ['الاختبار', 'Test', 2], ['الإطلاق', 'Go live', 1]] },
  routine: { name: ['بدء نشاط دوري', 'Start a regular activity'], days: 90, steps: [['تحديد المسؤول والجدول', 'Assign and schedule', 1], ['التنفيذ أول مرة', 'Do it the first time', 3], ['التكرار حسب الجدول', 'Repeat it on schedule', 3]] },
  decision: { name: ['قرار أو جهة أخرى', 'Needs a decision or another entity'], days: 0, steps: [['تجهيز الطلب', 'Prepare the request', 1], ['الحصول على القرار', 'Get the decision', 3], ['متابعة التنفيذ', 'Follow it up', 3]] },
}
export const PATH_KEYS = Object.keys(PATHS) as PathKey[]
export const CHECK: Pair = ['تحقق المقيّم من الدليل', 'Evaluator checks the evidence']
export const pathOf = (cfg: Config, k: PathKey): PathDef => { const o = cfg.settings.paths?.[k]; return o && o.steps?.length ? { ...PATHS[k], days: o.days, steps: o.steps } : PATHS[k] }

/** What usually closes a service gap, by the evidence its criterion asks for. */
const BY_TYPE: Record<string, PathKey> = { doc: 'sop', time: 'sop', percent: 'sop', record: 'routine', train: 'routine', site: 'routine', mystery: 'routine', count: 'routine', log: 'routine', review: 'routine' }
export function suggestPath(kind: 'evidence' | 'service', types: string[]): PathKey {
  if (kind === 'evidence') return 'submit'; const n = new Map<PathKey, number>(); for (const t of types) { const k = BY_TYPE[t] || 'digital'; n.set(k, (n.get(k) || 0) + 1) }
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] || 'sop' }
/** Calendar days for a path; a system change that starts from nothing takes twice as long. */
export const pathDays = (cfg: Config, k: PathKey, rows: Pick<GapRow, 'why'>[]) => { const d = pathOf(cfg, k).days; return k === 'digital' && rows.filter(r => r.why === 'none').length > rows.length / 2 ? d * 2 : d }

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const at = (s: string) => new Date(s + 'T12:00:00')
const works = (cfg: Config) => { const off = new Set(cfg.settings.weekend ?? DEFAULT_WEEKEND), hol = new Set(cfg.settings.holidays || []); return (d: Date) => !off.has(d.getDay()) && !hol.has(iso(d)) }
/** The first working day at least `n` calendar days from today. */
export function workdayIn(cfg: Config, n: number): string { const ok = works(cfg); const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); for (let i = 0; i < 60 && !ok(d); i++) d.setDate(d.getDate() + 1); return iso(d) }
/** One date for each share of the time, over the working days after `from`; the last one is `to` itself. */
export function spread(cfg: Config, from: string, to: string, shares: number[]): string[] {
  const ok = works(cfg); const days: string[] = []; const d = at(from), end = at(to); for (let i = 0; i < 2000; i++) { d.setDate(d.getDate() + 1); if (d > end) break; if (ok(d)) days.push(iso(d)) }
  const all = shares.reduce((a, b) => a + b, 0) || 1; let sum = 0
  return shares.map((s, i) => { sum += s; return i === shares.length - 1 || !days.length ? to : days[Math.min(days.length - 1, Math.max(0, Math.ceil(sum / all * days.length) - 1))] })
}
const share = (cfg: Config, k: PathKey, i: number) => pathOf(cfg, k).steps[i]?.[2] || 1
export function makeSteps(cfg: Config, k: PathKey, from: string, to: string): PlanStep[] {
  const def = pathOf(cfg, k).steps; const dates = spread(cfg, from, to, [...def.map(s => s[2] || 1), 1]); return [...def.map((s, i) => ({ name: [s[0], s[1]] as Pair, due: dates[i] })), { name: CHECK, due: to, check: true }] }
/** A new finish date moves only the steps that are still to come. */
export function moveSteps(cfg: Config, k: PathKey, steps: PlanStep[], to: string): PlanStep[] {
  const i = steps.findIndex(s => !s.done); if (i < 0) return steps; const rest = steps.slice(i); const dates = spread(cfg, todayISO(), to, rest.map((s, n) => s.check ? 1 : share(cfg, k, i + n))); return [...steps.slice(0, i), ...rest.map((s, n) => ({ ...s, due: dates[n] }))] }
/** Follows from the finish date and the path, so nobody has to choose them. */
export const effortTo = (due: string): Effort => { const d = Math.round((at(due).getTime() - at(todayISO()).getTime()) / 86400000); return d <= 35 ? 'S' : d <= 100 ? 'M' : 'L' }
export const PATH_REMEDY: Record<PathKey, GapRemedy> = { submit: 'quick', sop: 'procedure', digital: 'development', routine: 'procedure', decision: 'dependency' }
