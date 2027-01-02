/** Tegner en enkel figur av leddpunkter. Knær og albuer regnes ut, så armer og bein alltid har samme lengde. */
export type P = [number, number];
type Tone = 'utstyr' | 'vekt' | 'tynn' | 'pil';
export type Prop =
  | { t: 'l'; p: [number, number, number, number]; w?: number; c?: Tone }
  | { t: 'r'; p: [number, number, number, number]; c?: Tone }
  | { t: 'o'; p: [number, number, number]; c?: Tone; ring?: boolean }
  | { t: 'pil'; p: [number, number, number, number] }
  /** Stor hånd: midten av håndflaten og størrelse. */
  | { t: 'hånd'; p: [number, number, number]; closed?: boolean };
/** Kroppsdel som skal strekke, og som tegnes grønn. «bak» er beinet lengst unna. */
export type Mark = 'arm' | 'lår' | 'hofte bak' | 'legg bak' | 'bryst' | 'rygg' | 'brystside';

export interface Pose {
  /** Sett fra siden er standard. */
  view?: 'foran' | 'ovenfra' | 'hånd';
  hip: P;
  /** Grader fremover fra loddrett. −90 er liggende på ryggen med hodet til venstre. */
  lean?: number;
  head?: number;
  /** Krum rygg: positiv ned, negativ opp. */
  arch?: number;
  hand: P; hand2?: P; foot: P; foot2?: P;
  /** Retningen foten peker: 0 er høyre, −90 er opp. */
  toe?: number; toe2?: number;
  /** Hvilken vei leddet bøyes, 1 eller −1. */
  elbow?: number; elbow2?: number; knee?: number; knee2?: number;
  /** Kortere lår eller legg når de peker mot den som ser. */
  thigh?: number; shin?: number;
  hold?: 'manual' | 'manualer' | 'stang';
  /** Dreining og skyv av skuldrene, sett ovenfra. */
  turn?: number;
  /** Hvor langt skuldrene er ført frem (negativt) eller bak, mens kroppen står stille. */
  slide?: number;
  nose?: boolean;
  /** Ligger på siden med brystet mot den som ser, så begge armene og beina er like nær. */
  side?: boolean;
  /** Kortere underarm når den peker mot den som ser. */
  fore?: number;
  /** Lengre eller kortere hals, for å vise senkede eller hevede skuldre. */
  neck?: number;
  mark?: Mark[];
  props?: Prop[];
  /** Tegnes foran kroppen. */
  over?: Prop[];
}
export interface Drawing { base?: Prop[]; a: Pose; b: Pose; /** Mangler den, står det «Start» og «Slutt». Null gir ingen bildetekst. */
  labels?: [string, string] | null;
  /** Øvelsen har bare én stilling. */
  single?: boolean;
  /** En stilling før de to andre, for bevegelser med tre deler. */
  first?: { label: string; pose: Pose } }
export type Frame = 'first' | 'a' | 'b';
export const poseOf = (d: Drawing, f: Frame): Pose => (f === 'first' ? d.first?.pose ?? d.a : d[f]);
const posesOf = (d: Drawing): Pose[] => [...(d.first ? [d.first.pose] : []), d.a, d.b];

export const L = { torso: 28, upper: 15, fore: 14, thigh: 22, shin: 22, head: 11.5 };
const rad = (d: number) => (d * Math.PI) / 180;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Leddet mellom to like lange deler, og hvor enden faktisk havner når målet er for langt unna. */
export function bend(from: P, to: P, l1: number, l2: number, side: number): { joint: P; end: P } {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  const full = Math.hypot(dx, dy) || 0.001;
  const d = Math.min(l1 + l2 - 0.05, Math.max(Math.abs(l1 - l2) + 0.05, full));
  const ux = dx / full, uy = dy / full;
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const out = Math.sqrt(Math.max(0, l1 * l1 - along * along)) * side;
  return { joint: [from[0] + ux * along - uy * out, from[1] + uy * along + ux * out], end: [from[0] + ux * d, from[1] + uy * d] };
}

export interface Joints { shoulder: P; shoulder2: P; hip: P; hip2: P; head: P; elbow: P; elbow2: P; hand: P; hand2: P; knee: P; knee2: P; foot: P; foot2: P }

export function joints(p: Pose): Joints {
  if (p.view === 'ovenfra') {
    const a = rad(p.turn ?? 0), c = p.hip, w = 15, s = p.slide ?? 0;
    const shoulder: P = [c[0] - w * Math.cos(a), c[1] - w * Math.sin(a) + s], shoulder2: P = [c[0] + w * Math.cos(a), c[1] + w * Math.sin(a) + s];
    const one = bend(shoulder, p.hand, L.upper, L.fore, p.elbow ?? -1), two = bend(shoulder2, p.hand2 ?? p.hand, L.upper, L.fore, p.elbow2 ?? 1);
    return { shoulder, shoulder2, hip: c, hip2: c, head: c, elbow: one.joint, elbow2: two.joint, hand: one.end, hand2: two.end, knee: c, knee2: c, foot: c, foot2: c };
  }
  const front = p.view === 'foran', lean = rad(p.lean ?? 0), up = rad(p.head ?? p.lean ?? 0);
  const top: P = [p.hip[0] + L.torso * Math.sin(lean), p.hip[1] - L.torso * Math.cos(lean)];
  const shoulder: P = front ? [top[0] - 9, top[1]] : top, shoulder2: P = front ? [top[0] + 9, top[1]] : top;
  const hip: P = front ? [p.hip[0] - 5, p.hip[1]] : p.hip, hip2: P = front ? [p.hip[0] + 5, p.hip[1]] : p.hip;
  const e = p.elbow ?? 1, k = p.knee ?? (front ? 1 : -1);
  const th = p.thigh ?? L.thigh, sh = p.shin ?? L.shin;
  const arm = bend(shoulder, p.hand, L.upper, p.fore ?? L.fore, e), arm2 = bend(shoulder2, p.hand2 ?? p.hand, L.upper, L.fore, p.elbow2 ?? (front ? -e : e));
  const leg = bend(hip, p.foot, th, sh, k), leg2 = bend(hip2, p.foot2 ?? p.foot, th, sh, p.knee2 ?? (front ? -k : k));
  return {
    shoulder, shoulder2, hip, hip2, head: [top[0] + (L.head + (p.neck ?? 0)) * Math.sin(up), top[1] - (L.head + (p.neck ?? 0)) * Math.cos(up)],
    elbow: arm.joint, elbow2: arm2.joint, hand: arm.end, hand2: arm2.end, knee: leg.joint, knee2: leg2.joint, foot: leg.end, foot2: leg2.end,
  };
}

const at = (p: P) => `${r1(p[0])},${r1(p[1])}`;
const poly = (c: string, ...p: P[]) => `<polyline class="${c}" points="${p.map(at).join(' ')}"/>`;
const dot = (c: string, p: P, r: number) => `<circle class="${c}" cx="${r1(p[0])}" cy="${r1(p[1])}" r="${r}"/>`;

/** Håndflate, fingre og underarm, tegnet i ruten 40 × 60 rundt håndflaten. */
function hand([x, y, s]: [number, number, number], closed?: boolean): string {
  const ln = (w: number, c: string, ...p: P[]) => `<polyline style="stroke-width:${w}" class="f-hånd ${c}" points="${p.map(at).join(' ')}"/>`;
  const arm = ln(13, '', [0, 12], [0, 34]) + ln(22, '', [-2, 0], [2, 4]);
  const open = ln(5.5, '', [-10, -6], [-15, -25]) + ln(5.5, '', [-3.5, -8], [-5, -31]) + ln(5.5, '', [3.5, -8], [5, -31]) + ln(5.5, '', [10, -6], [14, -26]) + ln(6, '', [-10, 6], [-23, -5]);
  const fist = ln(22, '', [-3, -4], [3, -4]) + [-6, 0, 6].map((v) => ln(1.6, 'kant', [v, -14], [v, -4])).join('') + ln(8.5, 'kant', [-11, 3], [5, 1]) + ln(5.5, '', [-11, 3], [5, 1]);
  return `<g transform="translate(${x} ${y}) scale(${s})">${arm}${closed ? fist : open}</g>`;
}

function prop(x: Prop): string {
  if (x.t === 'hånd') return hand(x.p, x.closed);
  if (x.t === 'pil') {
    const [x1, y1, x2, y2] = x.p, a = Math.atan2(y2 - y1, x2 - x1);
    const wing = (d: number): P => [x2 - 6 * Math.cos(a + d), y2 - 6 * Math.sin(a + d)];
    return poly('f-pil', [x1, y1], [x2, y2]) + poly('f-pil', wing(0.6), [x2, y2], wing(-0.6));
  }
  const c = `f-${x.c ?? 'utstyr'}`;
  if (x.t === 'l') return `<line class="${c}" x1="${x.p[0]}" y1="${x.p[1]}" x2="${x.p[2]}" y2="${x.p[3]}"${x.w ? ` style="stroke-width:${x.w}"` : ''}/>`;
  if (x.t === 'r') return `<rect class="${c} f-flate" x="${x.p[0]}" y="${x.p[1]}" width="${x.p[2]}" height="${x.p[3]}" rx="2"/>`;
  return dot(x.ring ? `${c} f-ring` : `${c} f-flate`, [x.p[0], x.p[1]], x.p[2]);
}

function dumbbell([x, y]: P, front: boolean): string {
  return front ? dot('f-vekt f-flate', [x, y], 4.6) : `<line class="f-vekt" x1="${r1(x - 5)}" y1="${r1(y)}" x2="${r1(x + 5)}" y2="${r1(y)}"/>${dot('f-vekt f-flate', [x - 5.5, y], 3.6)}${dot('f-vekt f-flate', [x + 5.5, y], 3.6)}`;
}

const svg = (body: string, top: number) => `<svg class="figur" viewBox="0 ${top} 120 ${106 - top}" aria-hidden="true">${body}</svg>`;

/** Øverste kant av innholdet, felles for start og slutt. Da fjernes tomrom over liggende øvelser uten at de to får ulik størrelse. */
export function topOf(d: Drawing): number {
  const ys: number[] = [];
  const props = (list: Prop[] = []) => { for (const x of list) ys.push(x.t === 'o' ? x.p[1] - x.p[2] : x.t === 'hånd' ? x.p[1] - 36 * x.p[2] : x.t === 'r' ? x.p[1] : Math.min(x.p[1], x.p[3])); };
  props(d.base);
  for (const p of posesOf(d)) {
    props(p.props); props(p.over);
    if (p.view === 'hånd') continue;
    const j = joints(p);
    ys.push(j.head[1] - 5, j.hand[1] - (p.hold === 'stang' ? 8 : 4), j.hand2[1] - 4, j.elbow[1], j.elbow2[1], j.knee[1], j.knee2[1], j.foot[1] - 5, j.foot2[1] - 5);
  }
  return Math.max(-12, Math.min(40, Math.floor(Math.min(...ys) - 5)));
}

/** Hele tegningen som SVG. Innholdet kommer bare fra appens egne data. */
export function figureSvg(d: Drawing, frame: Frame): string {
  const p = poseOf(d, frame), j = joints(p), out: string[] = [];
  const top = p.view === 'ovenfra', front = p.view === 'foran', m = new Set(p.mark);
  if (p.view === 'hånd') return svg((p.props ?? []).map(prop).join(''), topOf(d));
  if (!top) out.push('<line class="f-gulv" x1="4" y1="101" x2="116" y2="101"/>');
  out.push(...[...(d.base ?? []), ...(p.props ?? []).filter((x) => x.t !== 'pil')].map(prop));
  if (top) {
    out.push(poly('f-arm', j.shoulder, j.elbow, j.hand), poly('f-arm', j.shoulder2, j.elbow2, j.hand2), poly('f-kropp', j.shoulder, j.hip, j.shoulder2));
    const a = rad(p.turn ?? 0), f = (x: number, y: number): P => [j.hip[0] + x * Math.cos(a) - y * Math.sin(a), j.hip[1] + x * Math.sin(a) + y * Math.cos(a)];
    if (m.has('brystside')) out.push(poly('f-strekk smal', f(-3, -4), f(-15, -4)), poly('f-strekk smal', j.shoulder, [(j.shoulder[0] + j.elbow[0]) / 2, (j.shoulder[1] + j.elbow[1]) / 2]));
    if (p.nose) out.push(dot('f-hode', f(0, -9), 2.6));
    out.push(dot('f-hode', j.head, 7.5));
  } else {
    const foot = (f: P, a: number): P => [f[0] + 7 * Math.cos(rad(a)), f[1] + 7 * Math.sin(rad(a))];
    const far = front || p.side ? '' : ' f-bak';
    const neck: P = [(j.shoulder[0] + j.shoulder2[0]) / 2, (j.shoulder[1] + j.shoulder2[1]) / 2];
    if (!front) out.push(poly(`f-arm${far}`, j.shoulder2, j.elbow2, j.hand2));
    out.push(poly(`f-bein${far}`, j.hip2, j.knee2, j.foot2, foot(j.foot2, p.toe2 ?? p.toe ?? (front ? 25 : 0))));
    const part = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    if (m.has('hofte bak')) out.push(poly('f-strekk', j.hip2, part(j.hip2, j.knee2, 0.75)));
    if (m.has('legg bak')) out.push(poly('f-strekk', part(j.knee2, j.foot2, 0.15), part(j.knee2, j.foot2, 0.8)));
    out.push(poly('f-bein', j.hip, j.knee, j.foot, foot(j.foot, front ? 180 - (p.toe ?? 25) : p.toe ?? 0)));
    out.push(poly('f-hals', neck, j.head));
    if (front) out.push(`<path class="f-bryst" d="M${at(j.shoulder)}L${at(j.shoulder2)}L${at(j.hip2)}L${at(j.hip)}Z"/>`);
    else {
      const m: P = [(neck[0] + j.hip[0]) / 2, (neck[1] + j.hip[1]) / 2 + (p.arch ?? 0) * 2];
      out.push(`<path class="f-kropp" d="M${at(j.hip)}Q${at(m)} ${at(neck)}"/>`);
    }
    if (m.has('lår')) out.push(poly('f-strekk', part(j.hip, j.knee, 0.2), part(j.hip, j.knee, 0.9)));
    if (m.has('rygg')) out.push(poly('f-strekk bred', part(j.hip, neck, 0.25), part(j.hip, neck, 0.95)));
    if (m.has('bryst')) out.push(poly('f-strekk bred', [j.shoulder[0] + 1, j.shoulder[1] + 4], [j.shoulder2[0] - 1, j.shoulder2[1] + 4]));
    out.push(dot('f-hode', j.head, 6.8));
    if (p.hold === 'stang') out.push(dot('f-vekt f-ring', j.hand, 9), dot('f-vekt f-flate', j.hand, 2.5));
    if (p.hold === 'manualer' && !front) out.push(dumbbell(j.hand2, false));
    const near = [poly('f-kant', j.elbow, j.hand), poly(`f-arm${m.has('arm') ? ' f-gronn' : ''}`, j.shoulder, j.elbow, j.hand)];
    const other = front ? [poly('f-kant', j.elbow2, j.hand2), poly('f-arm', j.shoulder2, j.elbow2, j.hand2)] : [];
    // Armen som tøyes, ligger over den som holder.
    out.push(...(m.has('arm') ? [...other, ...near] : [...near, ...other]));
    if (p.hold === 'manual' || p.hold === 'manualer') out.push(dumbbell(j.hand, front));
    if (p.hold === 'manualer' && front) out.push(dumbbell(j.hand2, true));
  }
  out.push(...[...(p.over ?? []), ...(p.props ?? []).filter((x) => x.t === 'pil')].map(prop));
  return svg(out.join(''), topOf(d));
}
