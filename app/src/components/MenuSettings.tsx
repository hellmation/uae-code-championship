import { useEffect, useRef, useState } from 'react'
import { useApp } from '../store/state'
import { MENU_FIXED, MENU_GROUPS, hiddenPages, menuName } from '../store/menu'
import { Icon } from './icons'
import { errMsg, useToast } from './ui'

/** One tick box for each section of the menu, saved together, for everyone. */
export function MenuSwitches({ onSaved }: { onSaved?: () => void }) {
  const { t, lang, snap, saveConfig } = useApp(); const L = (ar: string, en: string) => lang === 'ar' ? ar : en; const toast = useToast()
  const cfg = snap!.config; const now = hiddenPages(cfg); const [draft, setDraft] = useState<Set<string> | null>(null); const [busy, setBusy] = useState(false)
  const hidden = draft || now; const dirty = hidden.size !== now.size || [...hidden].some(p => !now.has(p))
  const flip = (p: string, show: boolean) => { const n = new Set(hidden); if (show) n.delete(p); else n.add(p); setDraft(n) }
  const save = async () => { setBusy(true); const settings = { ...cfg.settings }; const list = MENU_GROUPS.flatMap(g => [...g[1]] as string[]).filter(p => hidden.has(p)); if (list.length) settings.hiddenPages = list; else delete settings.hiddenPages
    try { await saveConfig(JSON.parse(JSON.stringify({ ...cfg, settings })), 'menu'); setDraft(null); toast(t('saved'), 'ok'); onSaved?.() } catch (e) { toast(errMsg(e, t), 'bad') } finally { setBusy(false) } }
  return <div className="ms-box">
    <p className="text-sm text-muted m-0 measure">{L('أزل العلامة عن القسم لإخفائه من القائمة لدى الجميع. لا يُحذف شيء، ويمكنك إظهاره في أي وقت.', 'Untick a section to hide it from the menu for everyone. Nothing is deleted, and you can show it again at any time.')}</p>
    <div className="ms-grid">{MENU_GROUPS.map(([g, pages]) => <fieldset key={g}><legend className="label">{t(g)}</legend>
      {pages.map(p => <label key={p} className="ms-row"><input type="checkbox" data-menu={p} checked={!hidden.has(p)} disabled={busy} onChange={e => flip(p, e.target.checked)} /><span>{menuName(p, lang)}</span>{hidden.has(p) && <span className="pill pill-muted">{L('مخفي', 'Hidden')}</span>}</label>)}</fieldset>)}</div>
    <p className="text-xs text-muted m-0">{L('تظهر دائمًا:', 'Always shown:')} {MENU_FIXED.map(p => menuName(p, lang)).join(L('، ', ', '))}.</p>
    <div className="flex flex-wrap items-center gap-2"><button type="button" className="btn btn-primary btn-sm" data-menu-save disabled={!dirty || busy} onClick={() => { void save() }}>{t('save')}</button>
      {hidden.size > 0 && <button type="button" className="btn btn-sm" disabled={busy} onClick={() => setDraft(new Set())}><Icon name="eye" />{L('إظهار الكل', 'Show all')}</button>}</div>
  </div>
}
export const menuEditName = (lang: string) => lang === 'ar' ? 'تعديل القائمة' : 'Edit menu'
/** The same tick boxes in a small window, opened from the end of the menu. */
export function MenuDialog({ onClose }: { onClose: () => void }) {
  const { t, lang } = useApp(); const box = useRef<HTMLDivElement>(null)
  useEffect(() => { const back = document.activeElement as HTMLElement | null; box.current?.querySelector<HTMLElement>('button')?.focus()
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { onClose(); return } if (e.key !== 'Tab' || !box.current) return
      const l = [...box.current.querySelectorAll<HTMLElement>('button:not(:disabled), input')]; const a = l[0], z = l[l.length - 1]
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() } }
    addEventListener('keydown', f); return () => { removeEventListener('keydown', f); if (back?.isConnected) back.focus({ preventScroll: true }) } }, [onClose])
  return <><div className="backdrop" onClick={onClose} /><div ref={box} className="modal" role="dialog" aria-modal="true" aria-labelledby="ms-title">
    <div className="flex items-center gap-2 px-5 py-3 border-b border-line"><Icon name="eye" className="text-accent-ink" /><h2 id="ms-title" className="card-title !m-0 flex-1">{menuEditName(lang)}</h2><button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label={t('close')}><Icon name="x" /></button></div>
    <div className="modal-body p-5"><MenuSwitches onSaved={onClose} /></div></div></>
}
