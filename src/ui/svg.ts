// Original line-art icons for menu buttons (SVG strings, 24x24 viewBox, drawn with thick outlines).
const wrap = (body: string) => `<svg viewBox="0 0 24 24" aria-hidden="true" class="ico">${body}</svg>`;
const S = 'stroke="#000" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"';

export const ICONS: Record<string, string> = {
  play: wrap(`<path d="M8 5 L19 12 L8 19 Z" fill="#fff" ${S}/>`),
  kit: wrap(`<rect x="4" y="4" width="16" height="16" rx="2" fill="var(--c1,#7dff3a)" ${S}/><rect x="8" y="8" width="8" height="8" rx="1" fill="var(--c2,#3af2ff)" ${S}/>`),
  tools: wrap(`<path d="M5 19 L13 11" stroke="#000" stroke-width="5" stroke-linecap="round"/><path d="M5 19 L13 11" stroke="#ffd23c" stroke-width="3" stroke-linecap="round"/><rect x="12" y="4" width="8" height="8" rx="1.5" transform="rotate(45 16 8)" fill="#9aa0b8" ${S}/>`),
  trophy: wrap(`<path d="M7 4 H17 V9 A5 5 0 0 1 7 9 Z" fill="#ffd23c" ${S}/><path d="M7 6 H4 A3 3 0 0 0 7 11 M17 6 H20 A3 3 0 0 1 17 11" fill="none" ${S}/><rect x="10" y="14" width="4" height="3" fill="#ffd23c" ${S}/><rect x="7" y="17" width="10" height="3" rx="1" fill="#e09a10" ${S}/>`),
  stats: wrap(`<rect x="4" y="12" width="4" height="8" fill="#3af2ff" ${S}/><rect x="10" y="7" width="4" height="13" fill="#7dff3a" ${S}/><rect x="16" y="4" width="4" height="16" fill="#ff5ad1" ${S}/>`),
  gear: wrap(`<path d="M12 3 L14 5.5 L17.5 4.8 L18 8.3 L21 10.2 L19.3 13.2 L20.6 16.5 L17.2 17.4 L15.6 20.6 L12 19.4 L8.4 20.6 L6.8 17.4 L3.4 16.5 L4.7 13.2 L3 10.2 L6 8.3 L6.5 4.8 L10 5.5 Z" fill="#c8cde0" ${S}/><circle cx="12" cy="12" r="3.2" fill="#545a78" ${S}/>`),
  back: wrap(`<path d="M15 4 L6 12 L15 20 Z" fill="#ff8ae0" ${S}/>`),
  next: wrap(`<path d="M9 4 L18 12 L9 20 Z" fill="#ff8ae0" ${S}/>`),
  prev: wrap(`<path d="M15 4 L6 12 L15 20 Z" fill="#ff8ae0" ${S}/>`),
  practice: wrap(`<path d="M12 3 L20 12 L12 21 L4 12 Z" fill="#5dff5d" ${S}/><path d="M12 8 L16 12 L12 16 L8 12 Z" fill="#fff" ${S}/>`),
  restart: wrap(`<path d="M18.5 8.5 A7.5 7.5 0 1 0 19.5 14" fill="none" stroke="#000" stroke-width="5" stroke-linecap="round"/><path d="M18.5 8.5 A7.5 7.5 0 1 0 19.5 14" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M14 4 L20 4 L20 10 Z" fill="#fff" ${S}/>`),
  home: wrap(`<path d="M3 12 L12 4 L21 12 L18 12 L18 20 L6 20 L6 12 Z" fill="#fff" ${S}/><rect x="10" y="14" width="4" height="6" fill="#545a78" ${S}/>`),
  music: wrap(`<path d="M9 17 V6 L19 4 V15" fill="none" stroke="#000" stroke-width="4"/><path d="M9 17 V6 L19 4 V15" fill="none" stroke="#fff" stroke-width="2"/><circle cx="7" cy="17" r="3" fill="#fff" ${S}/><circle cx="17" cy="15" r="3" fill="#fff" ${S}/>`),
  pause: wrap(`<rect x="6" y="5" width="4" height="14" rx="1" fill="#fff" ${S}/><rect x="14" y="5" width="4" height="14" rx="1" fill="#fff" ${S}/>`),
  close: wrap(`<path d="M6 6 L18 18 M18 6 L6 18" stroke="#000" stroke-width="5" stroke-linecap="round"/><path d="M6 6 L18 18 M18 6 L6 18" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`)
};

export function icon(name: string): HTMLElement {
  const s = document.createElement('span');
  s.className = 'ico-wrap';
  s.innerHTML = ICONS[name] || '';
  return s;
}
