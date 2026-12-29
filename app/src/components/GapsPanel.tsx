import { useApp } from '../store/state'
import { useGaps } from '../store/useGaps'
import type { GapTotals } from '../store/gaps'
import { buildPlans } from '../store/plans'
import { Icon } from './icons'

/** One bar for the state of the actions: without an action, being worked on, closed, not pursued, answered Yes since. */
export function GapBar({ g }: { g: GapTotals }) {
  const { lang } = useApp(); const L = (ar: string, en: string) => lang === 'ar' ? ar : en
  const parts = [{ k: 'done', n: g.closed + g.fixed, c: 'var(--ok)', l: L('أُغلقت أو أصبحت «نعم»', 'Closed or now answered Yes') }, { k: 'act', n: g.acting, c: 'var(--info)', l: L('لها إجراء جارٍ', 'With an action under way') }, { k: 'drop', n: g.dropped, c: 'var(--muted)', l: L('لن تُنفَّذ', 'Not pursued') }, { k: 'open', n: g.open, c: 'var(--line-2)', l: L('بلا إجراء', 'No action yet') }]
  return <div className="gp-bar"><span className="brief-bar" role="img" aria-label={parts.map(p => `${p.l} ${p.n}`).join(' · ')}>{parts.map(p => p.n > 0 && <i key={p.k} style={{ flex: p.n, background: p.c }} />)}</span>
    <div className="brief-legend">{parts.map(p => <span key={p.k}><i style={{ background: p.c }} />{p.l} <b className="num">{p.n}</b></span>)}</div></div>
}
/** The dashboard's view of the gap register: what is being done about the gaps found so far. */
export function GapsPanel() {
  const { lang, t } = useApp(); const L = (ar: string, en: string) => lang === 'ar' ? ar : en; const { rows, totals: g } = useGaps(); const { gaps, cycleId, snap } = useApp(); const { plans, unknown } = buildPlans(rows, gaps, cycleId!, snap!.config); const lateN = plans.filter(p => p.late).length; const drafts = plans.filter(p => !p.rec).length; const f1 = (n: number) => Math.round(n).toLocaleString('en')
  return <section className="card pad" id="gaps-panel"><div className="flex flex-wrap items-center gap-3 mb-3"><h2 className="card-title m-0 flex-1"><Icon name="alert" className="text-accent-ink" />{t('gapActions')}</h2><a className="btn btn-sm no-underline no-print" href="#/gaps">{L('فتح السجل', 'Open the register')}</a></div>
    {g.all === 0 ? <p className="m-0 text-sm text-muted">{L('لا فجوات بعد. تظهر هنا كل إجابة «جزئي» أو «لا» عند اعتماد كودها.', 'No gaps yet. Each Partial or No answer appears here once its code is approved.')}</p> : <>
      <div className="gp-nums">
        <a href="#/gaps?f=all"><b className="num">{g.all}</b><span>{L('فجوة', g.all === 1 ? 'gap' : 'gaps')}</span><small className="num">{L(`${f1(g.lost)} نقطة مفقودة`, `${f1(g.lost)} points lost`)}</small></a>
        <a href="#/gaps?f=open" data-tone={g.open ? 'warn' : undefined}><b className="num">{g.open}</b><span>{L('بلا إجراء', 'without an action')}</span><small className="num">{L(`${f1(g.openLost)} نقطة`, `${f1(g.openLost)} points`)}</small></a>
        <a href="#/gaps?f=late" data-tone={g.late ? 'bad' : undefined}><b className="num">{g.late}</b><span>{L('إجراء متأخر', g.late === 1 ? 'late action' : 'late actions')}</span></a>
        <a href="#/gaps?f=decision" data-tone={g.decisions ? 'flag' : undefined}><b className="num">{g.decisions}</b><span>{L('تنتظر قرار الإدارة', 'waiting for a management decision')}</span></a>
        <a href="#/gaps?f=closed" data-tone="ok"><b className="num">{g.closed + g.fixed}</b><span>{L('أُغلقت', 'closed')}</span></a>
      </div><GapBar g={g} />
      <p className="m-0 mt-3 text-sm" id="gaps-plans"><a href="#/gaps?v=plans">{L(`خطط التحسين: ${plans.length - drafts} معتمدة، ${drafts} مسودة تنتظر الاعتماد`, `Enhancement plans: ${plans.length - drafts} approved, ${drafts} ${drafts === 1 ? 'draft' : 'drafts'} to approve`)}</a>{lateN > 0 && <span className="text-bad-ink font-semibold"> · {L(`${lateN} متأخرة عن خطوتها`, `${lateN} late on ${lateN === 1 ? 'its' : 'their'} current step`)}</span>}{unknown.length > 0 && <span className="text-muted"> · {L(`${unknown.length} فجوة بلا سبب مسجَّل`, `${unknown.length} ${unknown.length === 1 ? 'gap' : 'gaps'} with no reason recorded`)}</span>}</p></>}
  </section>
}
