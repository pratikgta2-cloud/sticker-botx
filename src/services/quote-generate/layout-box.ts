import { createCanvas } from "canvas";

interface Pad {
  t: number;
  r: number;
  b: number;
  l: number;
}

const ZERO_PAD: Pad = { t: 0, r: 0, b: 0, l: 0 };

function normPad(pad: any): Pad {
  if (!pad) return ZERO_PAD;
  if (typeof pad === "number") return { t: pad, r: pad, b: pad, l: pad };
  return { t: pad.t || 0, r: pad.r || 0, b: pad.b || 0, l: pad.l || 0 };
}

export interface LayoutNode {
  kind: string;
  canvas?: any;
  x: number;
  y: number;
  w: number;
  h: number;
  mt?: number;
  srcY?: number;
  srcH?: number;
  bleed?: boolean;
  paint?: ((ctx: any, n: LayoutNode) => void) | null;
  dir?: string;
  gap?: number;
  pad?: Pad;
  align?: string;
  justify?: string;
  stretch?: boolean;
  bg?: ((ctx: any, n: LayoutNode) => void) | null;
  fg?: ((ctx: any, n: LayoutNode) => void) | null;
  minW?: number;
  maxW?: number;
  children?: LayoutNode[];
}

export function leaf(canvas: any, opts: any = {}): LayoutNode | null {
  if (!canvas) return null;
  if (canvas.width <= 1 && canvas.height <= 1) return null;
  let w = opts.w !== undefined ? opts.w : canvas.width;
  if (opts.maxW && w > opts.maxW) w = opts.maxW;
  return {
    kind: "leaf",
    canvas,
    srcY: 0,
    srcH: canvas.height,
    w,
    h: opts.h !== undefined ? opts.h : canvas.height,
    bleed: !!opts.bleed,
    paint: opts.paint || null,
    x: 0,
    y: 0
  };
}

export function box(opts: any = {}): LayoutNode {
  return {
    kind: "box",
    dir: opts.dir || "col",
    gap: opts.gap || 0,
    pad: normPad(opts.pad),
    align: opts.align || "start",
    justify: opts.justify || "start",
    stretch: !!opts.stretch,
    bg: opts.bg || null,
    fg: opts.fg || null,
    minW: opts.minW || 0,
    maxW: opts.maxW || 0,
    children: (opts.children || []).filter(Boolean),
    x: 0,
    y: 0,
    w: 0,
    h: 0
  };
}

function gapBefore(node: LayoutNode, child: LayoutNode, index: number): number {
  if (index === 0) return 0;
  return child.mt !== undefined ? child.mt : (node.gap || 0);
}

export function measure(n: LayoutNode): LayoutNode {
  if (n.kind === "leaf") return n;
  let w = 0;
  let h = 0;
  for (const c of n.children || []) measure(c);
  const pad = n.pad || ZERO_PAD;
  if (n.dir === "col") {
    let outerW = 0;
    for (let i = 0; i < (n.children || []).length; i++) {
      const c = (n.children || [])[i];
      const cw = c.bleed ? c.w : c.w + pad.l + pad.r;
      if (cw > outerW) outerW = cw;
      h += gapBefore(n, c, i) + c.h;
    }
    n.w = outerW;
  } else {
    for (const c of n.children || []) {
      if (c.h > h) h = c.h;
      w += c.w;
    }
    w += (n.gap || 0) * Math.max(0, (n.children || []).length - 1);
    n.w = w + pad.l + pad.r;
  }
  n.w = Math.ceil(n.w);
  n.h = Math.ceil(h + pad.t + pad.b);
  if (n.minW && n.w < n.minW) n.w = n.minW;
  if (n.maxW && n.w > n.maxW) n.w = n.maxW;
  return n;
}

export function place(n: LayoutNode, x: number, y: number, stretchW?: number): void {
  if (stretchW !== undefined && n.stretch) n.w = stretchW;
  n.x = Math.round(x);
  n.y = Math.round(y);
  x = n.x;
  y = n.y;
  if (n.kind === "leaf") return;
  const pad = n.pad || ZERO_PAD;
  const innerW = n.w - pad.l - pad.r;
  if (n.dir === "col") {
    let cy = y + pad.t;
    for (let i = 0; i < (n.children || []).length; i++) {
      const c = (n.children || [])[i];
      let cx = x + pad.l;
      if (c.bleed) cx = x + Math.max(0, (n.w - c.w) / 2);
      else if (n.align === "center" && c.w < innerW) cx += (innerW - c.w) / 2;
      cy += gapBefore(n, c, i);
      place(c, cx, cy, innerW);
      cy += c.h;
    }
  } else {
    const crossY = (c: LayoutNode) =>
      n.align === "center"
        ? y + pad.t + (n.h - pad.t - pad.b - c.h) / 2
        : y + pad.t;
    if (n.justify === "between" && (n.children || []).length === 2) {
      const [a, b] = n.children || [];
      const availA = innerW - b.w - (n.gap || 0);
      if (a.w > availA) a.w = Math.max(0, availA);
      place(a, x + pad.l, crossY(a));
      place(b, x + n.w - pad.r - b.w, crossY(b));
      return;
    }
    let cx = x + pad.l;
    for (const c of n.children || []) {
      place(c, cx, crossY(c));
      cx += c.w + (n.gap || 0);
    }
  }
}

export function render(ctx: any, n: LayoutNode): void {
  if (n.bg) n.bg(ctx, n);
  if (n.kind === "leaf") {
    if (n.paint) {
      n.paint(ctx, n);
    } else if (n.canvas && n.canvas.width > n.w + 1) {
      ctx.drawImage(fadeOverflow(n), n.x, n.y);
    } else {
      ctx.drawImage(n.canvas, 0, n.srcY || 0, n.canvas.width, n.srcH || n.canvas.height, n.x, n.y, n.canvas.width, n.srcH || n.canvas.height);
    }
  } else {
    for (const c of n.children || []) render(ctx, c);
  }
  if (n.fg) n.fg(ctx, n);
}

function fadeOverflow(n: LayoutNode): any {
  const w2 = Math.max(1, Math.round(n.w));
  const out = createCanvas(w2, n.srcH || n.canvas.height);
  const ctx = out.getContext("2d");
  ctx.drawImage(n.canvas, 0, n.srcY || 0, w2, n.srcH || n.canvas.height, 0, 0, w2, n.srcH || n.canvas.height);
  const fadeW = Math.min(w2, Math.round((n.srcH || n.canvas.height) * 0.9));
  const grad = ctx.createLinearGradient(w2 - fadeW, 0, w2, 0);
  grad.addColorStop(0, "rgba(0, 0, 0, 0)");
  grad.addColorStop(1, "rgba(0, 0, 0, 1)");
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = grad;
  ctx.fillRect(w2 - fadeW, 0, fadeW, n.srcH || n.canvas.height);
  return out;
}
