import { useState } from 'react'
import { useApp } from '../store/state'
import { CHECK, PATHS, PATH_KEYS, pathOf } from '../store/paths'
import { Icon } from './icons'
import type { Config, PathKey } from '../types'

type Paths = NonNullable<Config['settings']['paths']>
/** The ready-made paths of the enhancement plans: their days and their steps. Plans already approved keep the steps they have. */
export function PathSettings({ cfg, commit }: { cfg: Config; commit: (p: Paths) => void }) {
  const { lang } = useApp(); const L = (ar: string, en: string) => lang === 'ar' ? ar : en; const i = lang === 'ar' ? 0 : 1
  return <div className="card pad flex flex-col gap-3 md:col-span-2" id="path-settings"><div className="card-title"><Icon name="target" className="text-accent-ink" />{L('مسارات خطط التحسين', 'Enhancement plan paths')}</div>
    <p className="text-sm text-muted m-0 measure">{L('خطوات كل مسار ومدته المقترحة. يؤثر التعديل على الخطط الجديدة فقط.', 'The steps and suggested time of each path. Changes apply to new plans only.')}</p>
    <div className="pt-list">{PATH_KEYS.map(k => <details key={k} data-pathset={k}><summary>{PATHS[k].name[i]} <span className="text-sm text-muted num">· {pathOf(cfg, k).steps.length + 1} {L('خطوات', 'steps')}{pathOf(cfg, k).days ? ` · ${pathOf(cfg, k).days} ${L('يومًا', 'days')}` : ''}</span></summary><PathForm key={JSON.stringify(cfg.settings.paths?.[k] || 0)} cfg={cfg} k={k} commit={commit} /></details>)}</div></div>
}
function PathForm({ cfg, k, commit }: { cfg: Config; k: PathKey; commit: (p: Paths) => void }) {
  const { lang, t } = useApp(); const L = (ar: string, en: string) => lang === 'ar' ? ar : en; const cur = pathOf(cfg, k); const [days, setDays] = useState(String(cur.days)); const [steps, setSteps] = useState(cur.steps); const own = !!cfg.settings.paths?.[k]
  const clean = steps.map(([a, e, w]) => [a.trim() || e.trim(), e.trim() || a.trim(), w] as [string, string, number]).filter(s => s[0]); const d = Math.round(Number(days)); const ok = clean.length > 0 && Number.isFinite(d) && d >= 0 && d <= 730; const dirty = JSON.stringify([d, clean]) !== JSON.stringify([cur.days, cur.steps])
  const set = (n: number, j: 0 | 1, v: string) => setSteps(s => s.map((x, q) => q !== n ? x : j ? [x[0], v, x[2]] : [v, x[1], x[2]]))
  return <div className="mt-2"><label className="text-sm flex flex-wrap items-center gap-2">{L('المدة المقترحة بالأيام (0 = يحددها من يعتمد الخطة)', 'Suggested days (0 = set by whoever approves the plan)')}<input type="number" min={0} max={730} className="input !w-24" value={days} onChange={e => setDays(e.target.value)} /></label>
    {steps.map((s, n) => <div key={n} className="pt-row"><input className="input" dir="rtl" aria-label={`${L('الخطوة بالعربية', 'Step in Arabic')} ${n + 1}`} value={s[0]} onChange={e => set(n, 0, e.target.value)} /><input className="input" dir="ltr" aria-label={`${L('الخطوة بالإنجليزية', 'Step in English')} ${n + 1}`} value={s[1]} onChange={e => set(n, 1, e.target.value)} /><button type="button" className="btn btn-ghost btn-sm" aria-label={`${t('remove')} ${n + 1}`} disabled={steps.length < 2} onClick={() => setSteps(x => x.filter((_, q) => q !== n))}><Icon name="x" /></button></div>)}
    <p className="text-sm text-muted m-0 mt-2">{L('الخطوة الأخيرة ثابتة:', 'The last step is fixed:')} {CHECK[lang === 'ar' ? 0 : 1]}</p>
    <div className="flex flex-wrap gap-2 mt-3"><button type="button" className="btn btn-sm" disabled={steps.length >= 10} onClick={() => setSteps(s => [...s, ['', '', 2]])}><Icon name="plus" />{L('إضافة خطوة', 'Add a step')}</button><button type="button" className="btn btn-primary btn-sm" disabled={!ok || !dirty} onClick={() => commit({ ...cfg.settings.paths, [k]: { days: d, steps: clean } })}>{t('save')}</button>
      {own && <button type="button" className="btn btn-ghost btn-sm" onClick={() => { const p = { ...cfg.settings.paths }; delete p[k]; commit(p) }}>{L('العودة إلى الأصل', 'Back to the original')}</button>}</div></div>
}
