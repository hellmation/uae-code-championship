import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../store/state'
import { clarStatus, effective, master } from '../store/scoring'
import { useWaitingFiles } from '../store/useGaps'
import type { Cycle, WorkState } from '../types'
import { Icon } from './icons'
import { Modal, Opt, Req } from './ui'

/** Asked before a cycle is closed: what is still unfinished in it, and why it is closed all the same. */
export function CloseCycle({ cycle, onClose, onConfirm }: { cycle: Cycle; onClose: () => void; onConfirm: (left: number, note: string) => Promise<void> }) {
  const { t, lang, snap, cycleId, setCycleId } = useApp(); const L = (ar: string, en: string) => lang === 'ar' ? ar : en; const cy = cycle.id
  const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const waiting = useWaitingFiles()
  const n = useMemo(() => { const s: Record<WorkState, number> = { approved: 0, submitted: 0, returned: 0, draft: 0, none: 0 }; let clar = 0
    for (const c of master.codes) { const e = effective(snap!, cy, c.id); s[e.state]++; for (const [k, it] of Object.entries(e.answer?.items || {})) if (clarStatus(it, snap!.reviews.clarifications?.[cy]?.[c.id]?.[k]) === 'pending') clar++ }
    return { ...s, clar } }, [snap, cy])
  const left = master.codes.length - n.approved; const files = cycleId === cy ? waiting?.files || 0 : 0
  useEffect(() => { setNote('') }, [cy])
  const go = (hash: string) => { if (cycleId !== cy) setCycleId(cy); onClose(); location.hash = hash }
  const items = [{ k: 'submitted', n: n.submitted, l: L('كودًا بانتظار المراجعة', 'codes awaiting review'), h: '#/review' }, { k: 'returned', n: n.returned, l: L('كودًا أُعيدت للمقيّم ولم تُرسل', 'codes returned and not sent back'), h: '#/browse?st=returned' },
    { k: 'draft', n: n.draft, l: L('كودًا ما زالت مسودة', 'codes still in draft'), h: '#/browse?st=draft' }, { k: 'none', n: n.none, l: L('كودًا لم يبدأ', 'codes not started'), h: '#/browse?st=none' },
    { k: 'clar', n: n.clar, l: L('طلب توضيح بلا رد', 'clarification requests with no reply'), h: '#/review?tab=clar' }, { k: 'files', n: files, l: L('ملفًا من المنسقين لم يُراجع', 'focal points’ files not reviewed'), h: '#/focal' }].filter(x => x.n > 0)
  const name = lang === 'ar' ? cycle.name : cycle.name_en || cycle.name
  return <Modal open onClose={onClose} title={L(`إغلاق «${name}»`, `Close “${name}”`)} footer={<><button type="button" className="btn" onClick={onClose}>{t('cancel')}</button><button type="button" id="close-go" className={`btn ${left ? 'btn-danger' : 'btn-primary'}`} disabled={busy || (left > 0 && !note.trim())} onClick={async () => { setBusy(true); try { await onConfirm(left, note.trim()) } finally { setBusy(false) } }}>{left ? L('إغلاق رغم ذلك', 'Close anyway') : L('إغلاق الدورة', 'Close the cycle')}</button></>}>
    <div className="clz">
      {items.length === 0 ? <p className="clz-ok"><Icon name="checkCircle" />{L('كل الأكواد معتمدة ولا شيء مفتوح.', 'Every code is approved and nothing is open.')}</p> : <>
        <p className="m-0"><b>{left ? L(`${left} كودًا من ${master.codes.length} لم تُعتمد.`, `${left} of ${master.codes.length} codes are not approved.`) : L('كل الأكواد معتمدة، لكن بقي ما يلي مفتوحًا.', 'Every code is approved, but the following is still open.')}</b> {left ? L('لا يستطيع أحد تعديل الإجابات بعد الإغلاق، وتُحسب هذه الأكواد صفرًا في النتيجة.', 'Nobody can edit answers after closing, and these codes count as zero in the result.') : ''}</p>
        <ul className="clz-list">{items.map(x => <li key={x.k}><b className="num">{x.n}</b><span>{x.l}</span><button type="button" className="btn btn-sm" onClick={() => go(x.h)}>{t('view')}</button></li>)}</ul></>}
      <p className="m-0 text-sm text-muted">{L('يثبّت الإغلاق مُقيّم كل كود. تبقى إجراءات الفجوات قابلة للمتابعة.', 'Closing fixes who was assigned each code. Gap actions can still be followed up.')}</p>
      {items.length > 0 && <div className="field"><label className="label" htmlFor="close-note">{L('سبب الإغلاق الآن', 'Why close it now')}{left ? <Req /> : <Opt />}</label><textarea id="close-note" className="textarea" rows={2} value={note} onChange={e => setNote(e.target.value)} /></div>}
    </div>
  </Modal>
}
