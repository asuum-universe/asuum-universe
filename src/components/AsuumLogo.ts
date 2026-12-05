/**
 * AsuumLogo.ts — REUSABLE BRAND MARK
 * 5 EQUAL pillars · tight viewBox (66×36, no dead space) · soft sky blue
 * Stops carry classes taaki light-sidebar theme CSS se recolor ho sake.
 */

let uid = 0;

export interface LogoOptions {
  /** Visible pillar height in px */
  size?: number;
  className?: string;
  variant?: 'sky' | 'mono';
}

const PILLAR_W = 6;
const PILLAR_H = 36;
const PILLAR_X = [0, 15, 30, 45, 60];
const VB_W = 66;
const VB_H = 36;

export function asuumLogoSVG(opts: LogoOptions = {}): string {
  const height = opts.size ?? 13;
  const width = Math.round((height * VB_W) / VB_H * 100) / 100;
  const cls = opts.className ?? 'asuum-logo';
  const variant = opts.variant ?? 'sky';
  const id = `asuumLogoGrad${++uid}`;
  const fill = variant === 'mono' ? 'currentColor' : `url(#${id})`;

  const defs = variant === 'sky'
    ? `<defs><linearGradient id="${id}" x1="0" y1="1" x2="0" y2="0">
         <stop class="asuum-stop-a" offset="0%" stop-color="#0284c7"/>
         <stop class="asuum-stop-b" offset="52%" stop-color="#0ea5e9"/>
         <stop class="asuum-stop-c" offset="100%" stop-color="#7dd3fc"/>
       </linearGradient></defs>`
    : '';

  const rects = PILLAR_X.map((x, i) =>
    `<rect class="asuum-pillar asuum-pillar-${i + 1}" x="${x}" y="0" width="${PILLAR_W}" height="${PILLAR_H}" rx="${PILLAR_W / 2}"/>`
  ).join('');

  return `<svg class="${cls}" viewBox="0 0 ${VB_W} ${VB_H}" width="${width}" height="${height}" fill="${fill}" role="img" aria-label="Asuum">${defs}<g>${rects}</g></svg>`;
}

/** Expanded brand — logo cap-height ke barabar, "Asuum" text ke saath centered */
export function mountSidebarLogo(): void {
  const brand = document.querySelector('.sb-brand');
  if (!brand) return;
  if (brand.querySelector('.sb-logo-mark')) return;
  const holder = document.createElement('span');
  holder.className = 'sb-logo-mark';
  holder.innerHTML = asuumLogoSVG({ size: 13, variant: 'sky' });
  brand.insertBefore(holder, brand.firstChild);
}