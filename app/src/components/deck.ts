/* The printed version of a guidance page: the same slides the presenter shows, one to a page.
 * The slides are copied into a hidden frame of slide size that carries the page's own styles, with the print rules left out and the
 * screen rules applied, so what is printed is what is presented. Each slide is scaled until it fits, as it is while presenting; a long
 * reference continues over as many slides as it needs. */
import { useEffect, useRef } from 'react'

const W = 1536, H = 864   // 16 by 9 inches
export interface Deck { title: string; /** the class of the page the slides belong to */ cls: string; slides: HTMLElement[]; kind?: 'story' | 'page' }
declare global { interface Window { __deckPrint?: () => void } }

/** The page's style rules as text: rules for print are dropped, and every rule that asks about the screen is answered once, for a slide.
 * (When it prints, a browser would answer those questions, and work out vw and vh, from the paper of the printer instead.) */
function rulesOf(list: CSSRuleList, win: Window): string {
  let out = ''
  for (const r of Array.from(list)) {
    if (r instanceof CSSPageRule) continue
    if (r instanceof CSSMediaRule) { if (win.matchMedia(r.media.mediaText).matches) out += rulesOf(r.cssRules, win) }
    else if (r instanceof CSSSupportsRule) out += `@supports ${r.conditionText}{${rulesOf(r.cssRules, win)}}\n`
    else if (typeof CSSLayerBlockRule !== 'undefined' && r instanceof CSSLayerBlockRule) out += `@layer ${r.name}{${rulesOf(r.cssRules, win)}}\n`
    else if (r instanceof CSSFontFaceRule) out += r.cssText + '\n'
    else out += r.cssText.split(/(url\("[^"]*"\))/).map((t, i) => i % 2 ? t : inPx(t)).join('') + '\n'
  }
  return out
}
const inPx = (t: string) => t.replace(/(?<![\w#-])(-?\d*\.?\d+)[dsl]?v(w|h|min|max)\b/g, (_, n: string, u: string) => `${(Number(n) * (u === 'w' || u === 'max' ? W : H) / 100).toFixed(2)}px`)
const DECK_CSS = `@page { size: ${W}px ${H}px; margin: 0; }
html, body { width: ${W}px; height: auto !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; overflow: visible !important; scrollbar-width: none; background: var(--bg) !important; } body::before, body::after { display: none !important; }
*, *::before, *::after { animation: none !important; transition: none !important; print-color-adjust: exact !important; -webkit-print-color-adjust: exact !important; }
.deck-rg .no-print, .deck-p .in-actions, .deck-p .in-hint, .deck-p .in-link, .in-tally .in-btn, .in-qnav .in-btn, .sp-pick .in-btn, .deck-p .gd-qnav { display: none !important; } .deck-p .in-num dd { background: none; -webkit-text-fill-color: currentColor; } .deck-p .in-bg img { transform: none; }
.deck-p { position: relative !important; inset: auto !important; z-index: auto !important; width: ${W}px !important; height: ${H}px !important; overflow: hidden !important; break-after: page; break-inside: avoid; contain: paint; --ctl: 4.2rem; --p: .5; background: var(--bg); } .deck-p:last-child { break-after: auto; }
.deck-n { position: absolute; z-index: 9; inset-inline-end: 2.2rem; bottom: 1.35rem; font-size: .85rem; color: var(--muted); font-variant-numeric: tabular-nums; } .in-photo ~ .deck-n { color: rgba(255, 255, 255, .82); }
.deck-p > .in-scene[data-free] { overflow: hidden !important; padding-top: 3rem; justify-content: flex-start !important; } .deck-p > [data-free] > .in-wrap { width: 100%; flex: none; }
.deck-p .guide-type > .guide-body:first-child { padding-top: 1.1rem; } .deck-cont { opacity: .62; } .deck-p .sp-wi { display: none; } .deck-p .sp-wp { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; margin: 2rem 0 0; } .deck-p .sp-wp > div { padding: 1.1rem 1.25rem; border: 1px solid var(--line); border-radius: var(--r-card); background: var(--surface); } .deck-p .sp-wp dt { margin-bottom: .4rem; color: var(--accent-ink); font-weight: 700; line-height: 1.4; } .deck-p .sp-wp dd { margin: 0; font-size: 1rem; line-height: 1.6; } .deck-p a { text-decoration: none; }
.deck-p .sp-body:has(> .sp-ol):has(> .sp-note) { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); grid-template-rows: repeat(8, auto) 1fr; column-gap: 2.5rem; } .deck-p .sp-body:has(> .sp-ol):has(> .sp-note) > * { grid-column: 2; max-width: none; } .deck-p .sp-body:has(> .sp-ol):has(> .sp-note) > .sp-meta { grid-column: 1 / -1; } .deck-p .sp-body:has(> .sp-note) > .sp-ol { grid-column: 1; grid-row: 2 / 10; align-content: start; } .deck-p .guide-chev { display: none; } .deck-p .guide-body a.code-id { font-size: .72rem; }
.deck-rg { box-sizing: border-box; height: 100%; display: flex; align-items: center; padding: 3rem 6rem; } .deck-rg > .rg { width: 100%; margin: 0; }`

/** Scales a slide's content until it fits the room it has. */
function fit(slide: HTMLElement, page: HTMLElement) {
  const box = slide.querySelector<HTMLElement>(':scope > .in-wrap, :scope > .in-stage, :scope > .rg') || slide; const stage = box.classList.contains('in-stage')
  const cs = page.ownerDocument.defaultView!.getComputedStyle(slide); const room = stage ? H : box === slide ? H - 96 : H - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
  let z = 1; if (box.classList.contains('rg')) z = 1.7   // the readiness page is made for reading on a screen: larger on a slide
  if (z > 1) box.style.setProperty('zoom', String(z)); if (stage) box.classList.add('in-measure')
  for (let n = 0; n < 14; n++) { const h = box.getBoundingClientRect().height; if (h <= room + 1 || z <= .45) break; z = Math.max(.45, z * Math.min(.98, room / h)); box.style.setProperty('zoom', z.toFixed(3)); box.style.setProperty('--z', z.toFixed(3)) }
  if (stage) { box.classList.remove('in-measure'); box.style.height = `${H / z}px` }
}

const ATOM = /^(P|LI|TR|H[1-6]|BUTTON|DT|DD|A|SPAN|SVG|IMG)$/i, HEAD = /^(H[1-6]|THEAD)$/
/** Lays a long reference out over several slides: whole parts are kept together, and a part longer than a slide is split between its lines. */
function flow(slide: HTMLElement, next: () => HTMLElement): void {
  const wrap = slide.querySelector<HTMLElement>(':scope > .in-wrap')!; const src = wrap.cloneNode(true) as HTMLElement; wrap.replaceChildren()
  let path: { from: HTMLElement; to: HTMLElement }[] = [{ from: src, to: wrap }]
  const full = () => { const r = path[0].to; const p = r.closest('.deck-p')!.getBoundingClientRect(); return r.getBoundingClientRect().bottom > p.bottom - 62 }
  const fresh = () => !path[0].to.textContent?.trim()
  const shell = (el: HTMLElement) => { const c = el.cloneNode(false) as HTMLElement; c.removeAttribute('id'); return c }
  const turn = () => {   // a new slide, with the same boxes open; a heading left alone at the foot of the old one moves along
    const old = path; const carry: HTMLElement[][] = old.map(() => []); const begun = old.map(o => o.to.childElementCount > 0)
    for (let i = old.length - 1; i >= 0; i--) { const to = old[i].to; while (to.lastElementChild && HEAD.test(to.lastElementChild.tagName)) { const h = to.lastElementChild as HTMLElement; h.remove(); carry[i].unshift(h) } if (i && !to.childElementCount) to.remove(); else if (to.childElementCount) break }
    const root = next(); path = [{ from: src, to: root }]
    old.slice(1).forEach((o, i) => { const s = shell(o.from); path[i].to.append(...carry[i], s); path.push({ from: o.from, to: s })
      if (o.from.classList.contains('guide-type') && begun[i + 1] && !carry[i + 1].length) { const h = o.from.firstElementChild!.cloneNode(true) as HTMLElement; h.classList.add('deck-cont'); s.append(h) }
      if (o.from.tagName === 'TABLE' && begun[i + 1] && !carry[i + 1].length) { const th = o.from.querySelector(':scope > thead'); if (th) s.append(th.cloneNode(true)) }
      if (o.from.tagName === 'OL') { const done = Number((o.to as HTMLOListElement).start || 1) + o.to.querySelectorAll(':scope > li').length; (s as HTMLOListElement).start = done } })
    path[path.length - 1].to.append(...carry[old.length - 1]) }
  const put = (el: HTMLElement) => { const at = path.length - 1; const c = el.cloneNode(true) as HTMLElement; path[at].to.append(c); if (!full()) return
    const h = c.getBoundingClientRect().height; const atom = ATOM.test(el.tagName) || !el.childElementCount || HEAD.test(el.tagName) || el.tagName === 'THEAD' || Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent?.trim())
    c.remove(); const alone = fresh()
    if (!alone && (atom || h < H * (el.classList.contains('guide-type') ? .87 : .62))) { turn(); path[at].to.append(el.cloneNode(true)); return }
    if (atom) { path[at].to.append(c); return }
    const s = shell(el); path[at].to.append(s); path.push({ from: el, to: s }); for (const k of Array.from(el.children)) put(k as HTMLElement); path.pop() }
  for (const k of Array.from(src.children)) put(k as HTMLElement)
}

/** While a guidance page is open, Ctrl+P and the print command print its slides. */
export function useDeckPrint(run: () => void) {
  const live = useRef(run); useEffect(() => { live.current = run })
  useEffect(() => { const go = () => live.current(); window.__deckPrint = go
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === 'KeyP') { e.preventDefault(); go() } }
    window.addEventListener('keydown', key); return () => { window.removeEventListener('keydown', key); if (window.__deckPrint === go) delete window.__deckPrint } }, [])
}

/** A drawing that moves is printed as it ends, which is how it is drawn for people who ask for less motion. */
const SVG = 'data:image/svg+xml;base64,'
/** A PDF keeps a JPEG as it is and stores any other photograph uncompressed, so photographs are handed over as JPEG: a file a fraction of the size. */
function asJpeg(i: HTMLImageElement): string {
  const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d'); if (!g || !c.width) return i.src
  g.drawImage(i, 0, 0); return c.toDataURL('image/jpeg', .9)
}
let busy = false
export async function printDeck({ title, cls, slides, kind = 'story' }: Deck): Promise<void> {
  if (busy || !slides.length) return; busy = true; const was = document.title; document.documentElement.style.cursor = 'progress'
  const f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1; f.style.cssText = `position:fixed;left:-20000px;top:0;width:${W}px;height:${H}px;border:0;visibility:hidden`
  const end = () => { if (!busy) return; busy = false; document.title = was; document.documentElement.style.cursor = ''; window.setTimeout(() => f.remove(), 500) }
  try {
    document.body.append(f); const d = f.contentDocument!; d.open(); d.write('<!doctype html><html><head></head><body></body></html>'); d.close(); const h = d.documentElement
    for (const a of Array.from(document.documentElement.attributes)) if (a.name !== 'style') h.setAttribute(a.name, a.value)
    h.classList.remove('intro-presenting'); d.body.className = document.body.className; d.title = title; const cs = d.createElement('meta'); cs.setAttribute('charset', 'utf-8'); d.head.append(cs)
    const st = d.createElement('style'); st.textContent = Array.from(document.styleSheets).map(s => { try { return rulesOf(s.cssRules, f.contentWindow!) } catch { return '' } }).join('\n') + DECK_CSS; d.head.append(st)
    const page = () => { const p = d.createElement('div'); p.className = kind === 'story' ? `${cls} in-present deck-p` : 'deck-p'; d.body.append(p); return p }
    const jobs: [HTMLElement, HTMLElement][] = []
    for (const s of slides) { const el = d.importNode(s, true) as HTMLElement; el.querySelectorAll<HTMLElement>(':scope > .in-wrap, :scope > .in-stage').forEach(b => ['zoom', '--z', 'height'].forEach(k => b.style.removeProperty(k)))
      if (kind === 'story') { el.classList.remove('was-now', 'is-tall'); el.classList.add('is-now', 'is-in') }
      el.querySelectorAll('img').forEach(i => { i.loading = 'eager'; i.decoding = 'sync'; if (i.src.startsWith(SVG)) i.src = SVG + btoa(atob(i.src.slice(SVG.length)).replace('(prefers-reduced-motion: reduce)', 'all')) }); const p = page(); p.append(el); jobs.push([p, el]) }
    await Promise.all(Array.from(d.fonts).map(x => x.load().catch(() => { /* the fallback font is used */ }))); await Promise.all(Array.from(d.images).map(i => i.decode().catch(() => { /* printed without it */ })))
    const small = new Map<string, string>(); for (const i of Array.from(d.images)) if (i.src.startsWith('data:image/webp')) { const was = i.src; if (!small.has(was)) small.set(was, asJpeg(i)); i.src = small.get(was)! }
    await Promise.all(Array.from(d.images).map(i => i.decode().catch(() => { /* printed without it */ })))
    for (const [p, el] of jobs) { if (!el.hasAttribute('data-free')) { fit(el, p); continue }
      el.querySelectorAll(':scope > .in-wrap > :first-child > :not(:first-child)').forEach(n => n.remove()); let last = p; flow(el, () => { const q = page(); last.after(q); last = q; const s = el.cloneNode(false) as HTMLElement; const w = d.createElement('div'); w.className = 'in-wrap'; s.append(w); q.append(s); return w }) }
    const all = Array.from(d.querySelectorAll('.deck-p')); all.forEach((p, i) => { if (!i) return; const n = d.createElement('span'); n.className = 'deck-n'; n.dir = 'ltr'; n.textContent = `${i + 1} / ${all.length}`; p.append(n) })
    document.title = title; const win = f.contentWindow!; win.addEventListener('afterprint', end, { once: true }); window.setTimeout(end, 120000)
    await new Promise(r => window.setTimeout(r, 60)); win.focus(); win.print()
  } catch (e) { end(); throw e }
}
