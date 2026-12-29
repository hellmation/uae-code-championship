import { useApp } from '../store/state'
import { WHY, whysFor } from '../store/gaps'
import { kindOfWhy } from '../store/plans'
import { Req, Opt } from './ui'
import type { AnswerStatus, GapWhy } from '../types'

const HINT: Record<GapWhy, [string, string]> = {
  proof: ['فجوة أدلة: العمل قائم، والمطلوب تقديم ما يثبته.', 'Evidence gap: the work exists and only needs its proof.'],
  weak: ['فجوة أدلة: العمل قائم، والمطلوب دليل أقوى أو أحدث.', 'Evidence gap: the work exists and needs stronger or newer proof.'],
  partly: ['فجوة خدمة: بقي جزء من المطلوب لم يُنفَّذ.', 'Service gap: part of what is asked is not done yet.'],
  none: ['فجوة خدمة: المطلوب غير موجود ويحتاج إلى تنفيذ.', 'Service gap: what is asked does not exist and has to be put in place.'],
}
/** One click: why the answer is Partial or No. The enhancement plans are drafted from it. */
export function WhyEdit({ status, value, onChange, idp, required, compact }: { status: AnswerStatus | null; value: GapWhy | null; onChange: (w: GapWhy | null) => void; idp: string; required?: boolean; compact?: boolean }) {
  const { lang } = useApp(); const i = lang === 'ar' ? 0 : 1
  const label = status === 'no' ? ['لماذا «لا»؟', 'Why No?'][i] : ['لماذا «جزئي»؟', 'Why Partial?'][i]
  return <div className="why">{!compact && <div className="label !mb-1" id={idp + '-why'}>{label}{required ? <Req /> : <Opt />}</div>}
    <div className="seg why-seg" role="group" aria-label={compact ? `${label} ${idp}` : undefined} aria-labelledby={compact ? undefined : idp + '-why'}>{whysFor(status).map(w => <button key={w} type="button" data-why={w} aria-pressed={value === w} onClick={() => onChange(value === w ? null : w)}>{WHY[w][i]}</button>)}</div>
    {!compact && value && <p className="why-hint">{HINT[value][i]}</p>}</div>
}
export function WhyPill({ why }: { why: GapWhy }) {
  const { lang } = useApp(); const i = lang === 'ar' ? 0 : 1
  return <span className="pill pill-muted" title={HINT[why][i]}>{(kindOfWhy(why) === 'evidence' ? ['فجوة أدلة', 'Evidence gap'] : ['فجوة خدمة', 'Service gap'])[i]}: {WHY[why][i]}</span>
}
