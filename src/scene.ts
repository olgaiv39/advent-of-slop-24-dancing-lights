import { clamp, ease } from './audio';
import type { Features } from './audio';

export const styles = ['Midwinter', 'Gothic Christmas', 'Symphonic Metal'] as const;
export type Style = 0 | 1 | 2;
type Point = [number, number];
type Colors = [string, string, string, string];
const schemes: { colors: Colors; beam: number; sweep: number; speed: number; vault: number; pulse: number }[] = [
  { colors: ['#436dc6', '#aacaff', '#d2e7ff', '#abbafa'], beam: .60, sweep: 87, speed: .18, vault: 1.12, pulse: .25 },
  { colors: ['#9a253e', '#9375d4', '#ffe1a0', '#6f429e'], beam: .78, sweep: 132, speed: .29, vault: 1, pulse: .48 },
  { colors: ['#fc1d49', '#4286ee', '#f4efff', '#3b54ff'], beam: 1.15, sweep: 212, speed: .69, vault: .78, pulse: .78 },
];

const windows = [
  [new Path2D('M197 577L199 218Q204 129 255 83Q301 132 310 212L315 567Z'), new Path2D('M681 574L687 210Q697 131 744 83Q794 124 801 212L806 565Z')],
  [new Path2D('M151 640L156 447Q158 392 212 351Q262 394 272 442L279 635Z'), new Path2D('M726 636L728 444Q737 392 785 352Q836 392 849 447L852 639Z')],
];
const locations = [
  { lamp: [[84, 392], [917, 393], [39, 640], [961, 639]] as Point[], top: 191, width: 130, stage: 685, floor: 798, pane: [[197,85,315,574],[683,85,807,574]], columns: [143,355,644,847] },
  { lamp: [[82, 533], [919, 533], [46, 685], [953, 684]] as Point[], top: 388, width: 106, stage: 717, floor: 775, pane: [[151,350,278,638],[723,350,852,638]], columns: [104,318,679,898] },
];
export const candleCount = 24;
const n = (i: number) => { const x = Math.sin(i * 123.91 + 92.4) * 43758.5453; return x - Math.floor(x); };
const opacity = (hex: string, a: number) => hex + Math.round(clamp(a) * 255).toString(16).padStart(2, '0');

function glow(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string, alpha: number) {
  if (alpha < .012) return;
  c.save();
  c.translate(x, y); c.scale(rx, ry);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, opacity(color, alpha));
  g.addColorStop(.34, opacity(color, alpha * .52));
  g.addColorStop(1, opacity(color, 0));
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

function beam(c: CanvasRenderingContext2D, origin: Point, tip: Point, spread: number, color: string, strength: number) {
  if (strength < .015) return;
  const [x,y] = origin, [ex,ey] = tip;
  const span = Math.hypot(ex - x, ey - y) || 1;
  const ux = (ey - y) / span, uy = (x - ex) / span;
  c.save();
  c.shadowBlur = 20;
  c.shadowColor = opacity(color, strength * .44);
  const g = c.createLinearGradient(x, y, ex, ey);
  g.addColorStop(0, opacity(color, strength * .66));
  g.addColorStop(.16, opacity(color, strength * .40));
  g.addColorStop(.68, opacity(color, strength * .18));
  g.addColorStop(1, opacity(color, 0));
  c.fillStyle = g;
  for (const w of [spread, spread * .61, spread * .26]) {
    c.beginPath();
    c.moveTo(x + ux * 3, y + uy * 3);
    c.lineTo(ex + ux * w, ey + uy * w);
    c.lineTo(ex - ux * w, ey - uy * w);
    c.lineTo(x - ux * 3, y - uy * 3);
    c.fill();
  }
  c.restore();
}

function spark(c: CanvasRenderingContext2D, x: number, y: number, radius: number, alpha: number, color: string) {
  if (alpha <= .025) return;
  c.fillStyle = opacity(color, alpha);
  c.beginPath();
  c.moveTo(x, y - radius); c.quadraticCurveTo(x + .9, y - 1, x + radius * .62, y);
  c.quadraticCurveTo(x + .8, y + 1, x, y + radius);
  c.quadraticCurveTo(x - .8, y + 1, x - radius * .62, y);
  c.quadraticCurveTo(x - .9, y - 1, x, y - radius);
  c.fill();
}

export class Scene {
  private image: HTMLImageElement[] = [];
  private loading: Promise<void>[] = [];
  private music = { low: 0, center: 0, silver: 0, accent: 0, room: 0 };
  private style: Style = 1;
  private clock = 0;
  private ignition = 0;
  private width = 0;
  private height = 0;
  private layout = 0;
  private dpr = 1;
  private steady = 0;
  private backing = document.createElement('canvas');
  private backingLayout = -1;
  ready = false;
  reduce = false;
  intensity = .75;
  constructor(private canvas: HTMLCanvasElement) {}
  private load(index: number) {
    if (!this.loading[index]) {
      const img = new Image();
      img.src = index ? './hall-portrait.webp' : './hall.webp';
      this.image[index] = img;
      this.loading[index] = img.decode();
    }
    return this.loading[index]!;
  }
  async resize(w: number, h: number) {
    const layout = w / h < .83 ? 1 : 0;
    this.width = w; this.height = h; this.layout = layout;
    this.dpr = Math.min(devicePixelRatio || 1, w < 700 ? 1.45 : 1.35, Math.sqrt(1700000 / (w * h)));
    this.setSize();
    await this.load(layout);
    this.ready = true;
    this.draw();
  }
  private setSize() {
    this.canvas.width = Math.max(1, Math.round(this.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(this.height * this.dpr));
  }
  styleTo(style: Style) { this.style = style; }
  light() { this.ignition = Math.max(.001, this.ignition); }
  reset() { this.ignition = 0; this.music = { low: 0, center: 0, silver: 0, accent: 0, room: 0 }; }

  update(f: Features, dt: number) {
    if (!this.reduce) this.clock += dt;
    if (this.ignition > 0) this.ignition = this.reduce ? 1 : Math.min(1, this.ignition + dt / 4.3);
    const m = this.music;
    m.low = ease(m.low, f.sub * .32 + f.bass * .48 + f.lowMid * .2, dt, .18, .8);
    m.center = ease(m.center, f.mid * .56 + f.lowMid * .24 + f.upper * .2, dt, .29, 1.05);
    m.silver = ease(m.silver, f.high * .68 + f.upper * .20 + f.flux * .12, dt, .14, .8);
    m.accent = ease(m.accent, clamp(f.transient * .72 + f.pulse * .28), dt, .13, .52);
    m.room = ease(m.room, f.sustained * .75 + f.rms * .15 + f.dynamics * .1, dt, 1.05, 2.2);
    // Drop backing resolution on persistently slow displays while keeping framing fixed.
    this.steady = dt > .044 ? this.steady + dt : Math.max(0, this.steady - dt * .7);
    if (this.steady > 2.3 && this.dpr > .72) {
      this.dpr *= .85;
      this.setSize();
      this.steady = 0;
    }
  }

  draw() {
    if (!this.ready) return;
    this.render(this.canvas, this.layout);
  }

  private render(canvas: HTMLCanvasElement, layout: number, postcard = false, greeting = '') {
    const c = canvas.getContext('2d', { alpha: false })!;
    const img = this.image[layout];
    if (!img?.complete || !img.naturalWidth) return;
    const w = canvas.width, h = canvas.height;
    const viewScale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const iw = img.naturalWidth * viewScale, ih = img.naturalHeight * viewScale;
    const x = (w - iw) / 2, y = (h - ih) * (layout ? .44 : .15);
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (canvas === this.canvas) {
      if (this.backing.width !== w || this.backing.height !== h || this.backingLayout !== layout) {
        this.backing.width = w;
        this.backing.height = h;
        this.backingLayout = layout;
        this.backing.getContext('2d', { alpha: false })!.drawImage(img, x, y, iw, ih);
      }
      c.drawImage(this.backing, 0, 0);
    } else {
      c.drawImage(img, x, y, iw, ih);
    }
    c.setTransform(iw / 1000, 0, 0, ih / 1000, x, y);
    const pos = locations[layout]!, preset = schemes[this.style]!;
    const [low, mid, crystal, vault] = preset.colors;
    const m = this.music, t = this.clock;
    const dim = this.intensity * (this.reduce ? .70 : 1);
    const slow = this.reduce ? 0 : Math.sin(t * preset.speed);
    c.globalCompositeOperation = 'screen';

    glow(c, 500, pos.stage + 15, 520, 113, low, (.09 + .65 * m.low) * dim);
    glow(c, 500 + slow * 102, pos.floor + 66, 466, 77 + m.low * 42, low, (.04 + .36 * m.low) * dim);
    glow(c, 510, pos.stage - (layout ? 77 : 112), 134 + m.center * 60, 127, mid, (.035 + .48 * m.center) * dim);
    glow(c, 500, layout ? 240 : 66, 350 + 220 * m.room, layout ? 228 : 260, vault, (.045 + .62 * m.room) * dim * preset.vault);

    pos.columns.forEach((column, i) => {
      glow(c, column, pos.stage - 76, 43 + m.low * 15, 171, i % 2 ? mid : low, (.045 + .33 * m.low + .27 * m.room) * dim);
    });

    windows[layout]!.forEach((shape, i) => {
      const [x0, y0, x1, y1] = pos.pane[i]!;
      const cx = (x0! + x1!) / 2;
      c.save(); c.clip(shape);
      glow(c, cx, (y0! + y1!) * .52, 94, 255, mid, (.09 + .34 * m.center + .17 * m.room) * dim);
      for (let j = 0; j < (this.reduce ? 13 : 34); j++) {
        const px = x0! + (x1! - x0!) * n(j + i * 70) + Math.sin(j * 3 + t * .6) * 9;
        const py = y0! + (((t * (13 + n(j + 143) * 23) + n(j * 11 + i) * 450) % (y1! - y0! + 1)));
        const pane = (px - x0!) / (x1! - x0!);
        if (Math.abs(pane - .49) < .024 || Math.abs(pane - .24) < .017 || Math.abs(pane - .75) < .017) continue;
        c.fillStyle = opacity('#dbe9ff', .22 + n(j * 41) * .46);
        c.beginPath(); c.ellipse(px, py, .6 + n(j + 17) * 1.9, .8 + n(j + 18) * 2.2, 0, 0, Math.PI * 2); c.fill();
      }
      c.restore();
    });

    const beamEnergy = (.045 + m.center * .19 + m.room * .23 + m.accent * preset.pulse * .35) * dim * preset.beam;
    for (let i = 0; i < 2; i++) {
      const dir = i ? -1 : 1;
      const ex = 500 + dir * (slow * preset.sweep - 92);
      beam(c, pos.lamp[i]!, [ex, pos.stage + 17], 83 + m.room * 37, i ? mid : crystal, beamEnergy);
      beam(c, pos.lamp[i + 2]!, [500 + dir * (120 + slow * preset.sweep * .8), layout ? 300 : 70], 125, i ? low : mid, beamEnergy * (.53 + m.room * .49));
      glow(c, pos.lamp[i]![0], pos.lamp[i]![1], 19, 22, i ? mid : crystal, beamEnergy * 1.4);
      glow(c, pos.lamp[i + 2]![0], pos.lamp[i + 2]![1], 18, 19, i ? low : mid, beamEnergy * 1.6);
      glow(c, ex, pos.stage + 3, 144, 16, i ? mid : crystal, beamEnergy * 1.24);
    }
    const stageHighlight = (.09 * m.center + m.accent * .31 + m.room * .11) * dim;
    glow(c, 282, pos.stage - 106, 112, 55, crystal, stageHighlight);
    glow(c, 696, pos.stage - 87, 124, 56, mid, stageHighlight);
    glow(c, 500, pos.top, pos.width * .76, 89, crystal, (.06 + .50 * m.silver + m.room * .17) * dim);
    for (let i = 0; i < 25; i++) {
      const px = 500 + (n(i + 56) - .5) * pos.width * 1.18;
      const py = pos.top - 50 + n(i + 300) * 87;
      const flicker = this.reduce ? .35 : (.5 + .5 * Math.sin(t * (1.3 + n(i + 72) * 3) + i * 21)) ** 4;
      spark(c, px, py, 1.4 + flicker * 4.2, (.10 + m.silver * .78 + m.accent * .25) * flicker * dim, crystal);
    }
    glow(c, 500 - slow * 110, pos.stage - 45, 332, 42, mid, (.02 + m.room * .15) * dim);
    if (!this.reduce) {
      for (let i = 0; i < 17; i++) {
        const px = 98 + (n(i + 91) * 805 + t * (2 + n(i + 61) * 6)) % 805;
        const py = pos.stage - (45 + n(i + 119) * 180) + Math.sin(t * .22 + i) * 9;
        spark(c, px, py, 1.2 + n(i + 51) * 1.6, (.07 + m.silver * .25) * dim * n(i + 394), crystal);
      }
    }
    c.globalCompositeOperation = 'source-over';

    for (let i = 0; i < candleCount; i++) {
      const px = 75 + i * (850 / (candleCount - 1)) + (n(i + 20) - .5) * 8;
      const py = pos.stage - 5 + n(i * 7) * 5;
      const height = 5.5 + n(i + 48) * 6.8;
      const wax = layout ? 4.4 : 3.35;
      const flameY = py - height;
      const lighting = clamp((this.ignition * 26 - i) / 2) || (i === 3 || i === 12 || i === 20 ? .48 : 0);
      const flicker = this.reduce ? .88 : .84 + Math.sin(t * (4 + n(i + 69) * 7) + i * 3.77) * .09 + Math.sin(t * 2.9 + i * 1.41) * .047;
      const strength = lighting * flicker * (.83 + m.accent * .17);
      const g = c.createLinearGradient(px - wax, 0, px + wax, 0);
      g.addColorStop(0, '#423229'); g.addColorStop(.48, strength ? '#e5c597' : '#746957'); g.addColorStop(1, '#625044');
      c.fillStyle = g;
      c.fillRect(px - wax / 2, py - height, wax, height);
      c.fillStyle = '#b7a481';
      c.fillRect(px - wax / 2, py - height, wax, 1.35);
      if (lighting > 0) {
        c.globalCompositeOperation = 'screen';
        glow(c, px, flameY - 5, 23 + strength * 9, 26 + strength * 13, '#ff983e', strength * .48);
        glow(c, px, py + 4, 17, 7, '#ec9f55', strength * .48);
        glow(c, px, pos.floor + 7 + n(i + 92) * 13, 6 + n(i + 10) * 5, 19 + n(i + 15) * 11, '#f4a557', strength * .14);
        c.globalCompositeOperation = 'source-over';
        c.beginPath();
        c.moveTo(px, flameY);
        c.bezierCurveTo(px - wax * .79, flameY - 4, px - 2, flameY - 7, px + (flicker - .77) * 12, flameY - 11 * strength - 2);
        c.bezierCurveTo(px + wax * .73, flameY - 4, px + wax * .63, flameY - .1, px, flameY);
        c.fillStyle = '#ffc87c'; c.fill();
        c.fillStyle = '#fff2c7'; c.fillRect(px - .65, flameY - 5, 1.35, 3.9);
      }
    }

    if (postcard) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      const margin = w * .024, unit = w / 2400;
      const ink = c.createLinearGradient(0, h * .7, 0, h);
      ink.addColorStop(0, '#090b1600'); ink.addColorStop(1, '#090b16e8');
      c.fillStyle = ink; c.fillRect(0, h * .7, w, h * .3);
      c.strokeStyle = '#c9a776'; c.lineWidth = Math.max(1, 2 * unit);
      c.strokeRect(margin, margin, w - margin * 2, h - margin * 2);
      c.strokeRect(margin + 7 * unit, margin + 7 * unit, w - margin * 2 - 14 * unit, h - margin * 2 - 14 * unit);
      c.textAlign = 'center'; c.fillStyle = '#f6e8d6';
      c.font = `italic ${78 * unit}px Georgia`;
      c.fillText('Winter Nocturne', w / 2, h - margin - 75 * unit);
      c.font = `${29 * unit}px Georgia`;
      c.fillText(greeting || 'Season’s greetings', w / 2, h - margin - 30 * unit, w - margin * 4);
    }
  }

  capture(postcard: boolean, greeting: string) {
    const shot = document.createElement('canvas');
    shot.width = this.layout ? 1600 : 2400;
    shot.height = this.layout ? 2400 : 1350;
    this.render(shot, this.layout, postcard, greeting);
    return shot;
  }
}
