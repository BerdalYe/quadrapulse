// Tiny DOM helpers.
type Attrs = Record<string, any>;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Node | string | null | false | undefined)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k in el && typeof v !== 'string') (el as any)[k] = v;
    else el.setAttribute(k, String(v));
  }
  for (const c of kids) if (c != null && c !== false) el.append(c as any);
  return el;
}
export const ui = () => document.getElementById('ui')!;
export function clearUI() { ui().innerHTML = ''; }
export function toast(msg: string, ms = 1800) {
  const t = h('div', { class: 'toast' }, msg);
  ui().append(t);
  setTimeout(() => t.remove(), ms);
}
export function download(name: string, text: string, type = 'application/json') {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); a.remove();
}
export function pickFile(accept: string): Promise<File | null> {
  return new Promise(res => {
    const i = h('input', { type: 'file', accept, style: { display: 'none' } }) as HTMLInputElement;
    i.addEventListener('change', () => { res(i.files && i.files[0] ? i.files[0] : null); i.remove(); });
    document.body.append(i); i.click();
  });
}
export function fmtTime(s: number) {
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${m}:${r.toString().padStart(2, '0')}`;
}
