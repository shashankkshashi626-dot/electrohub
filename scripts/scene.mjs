// Isometric drawing tools and the component drawings, shared by illustrations.mjs and project-pictures.mjs.
const C = Math.cos(Math.PI / 6), S = 0.5;
const shade = (hex, f) => "#" + [1, 3, 5].map((i) => {
  const v = parseInt(hex.slice(i, i + 2), 16);
  return Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f).toString(16).padStart(2, "0");
}).join("");

export class Scene {
  constructor() { this.out = []; this.b = [1e9, 1e9, -1e9, -1e9]; }
  p(x, y, z = 0) {
    const px = (x - y) * C, py = (x + y) * S - z;
    this.b = [Math.min(this.b[0], px), Math.min(this.b[1], py), Math.max(this.b[2], px), Math.max(this.b[3], py)];
    return `${px.toFixed(1)},${py.toFixed(1)}`;
  }
  poly(pts, fill, extra = "") { this.out.push(`<path d="M${pts.map((q) => this.p(...q)).join("L")}Z" fill="${fill}"${extra}/>`); return this; }
  line(pts, stroke, w = 1) { this.out.push(`<path d="M${pts.map((q) => this.p(...q)).join("L")}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`); return this; }
  box(x, y, z, w, d, h, c, top) {
    const t = z + h;
    this.poly([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, t], [x, y + d, t]], shade(c, -0.18));
    this.poly([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, t], [x + w, y, t]], shade(c, -0.36));
    return this.poly([[x, y, t], [x + w, y, t], [x + w, y + d, t], [x, y + d, t]], top ?? shade(c, 0.06));
  }
  shadow(x, y, w, d, o = 5) { return this.poly([[x + o, y + o], [x + w + o, y + o], [x + w + o, y + d + o], [x + o, y + d + o]], "#0B2239", ' opacity=".13"'); }
  disc(x, y, z, r, fill, stroke = "") {
    const [cx, cy] = this.p(x, y, z).split(",").map(Number);
    this.p(x - r, y + r, z); this.p(x + r, y - r, z);
    this.out.push(`<ellipse cx="${cx}" cy="${cy}" rx="${(r * 1.2247).toFixed(1)}" ry="${(r * 0.7071).toFixed(1)}" fill="${fill}"${stroke}/>`);
    return this;
  }
  cyl(x, y, z, r, h, c, top) {
    const [cx, cy] = this.p(x, y, z).split(",").map(Number), rx = r * 1.2247, ry = r * 0.7071;
    this.p(x - r, y + r, z); this.p(x + r, y - r, z + h);
    this.out.push(`<path d="M${(cx - rx).toFixed(1)},${cy}a${rx.toFixed(1)},${ry.toFixed(1)} 0 0 0 ${(2 * rx).toFixed(1)},0v${-h}h${(-2 * rx).toFixed(1)}Z" fill="${shade(c, -0.24)}"/>`);
    return this.disc(x, y, z + h, r, top ?? shade(c, 0.1));
  }
  // A row of pin sockets with gold contacts
  header(x, y, z, n, along, pitch = 5, h = 8) {
    const [w, d] = along === "x" ? [n * pitch, pitch] : [pitch, n * pitch];
    this.box(x, y, z, w, d, h, "#222A33");
    for (let i = 0; i < n; i++) {
      const px = along === "x" ? x + i * pitch + pitch / 2 : x + pitch / 2, py = along === "x" ? y + pitch / 2 : y + i * pitch + pitch / 2;
      this.poly([[px - 1.1, py - 1.1, z + h], [px + 1.1, py - 1.1, z + h], [px + 1.1, py + 1.1, z + h], [px - 1.1, py + 1.1, z + h]], "#E2B65A");
    }
    return this;
  }
  pcb(x, y, w, d, c, h = 3) {
    this.shadow(x, y, w, d, 6).box(x, y, 0, w, d, h, c, c);
    for (const [hx, hy] of [[x + 5, y + 5], [x + w - 5, y + 5], [x + 5, y + d - 5], [x + w - 5, y + d - 5]]) this.disc(hx, hy, h, 2.3, "#E8EDF1", ' stroke="#D3A648" stroke-width="1"');
    return this;
  }
  trace(pts, c, z = 3) { this.line(pts.map(([x, y]) => [x, y, z]), c, 1.1); const e = pts.at(-1); return this.disc(e[0], e[1], z, 1.2, "#D9B25C"); }
  chip(x, y, z, w, d, h = 6) { return this.box(x, y, z, w, d, h, "#2B333D").disc(x + 5, y + 5, z + h, 1.5, "#77818C"); }
  smd(x, y, z, c = "#C9A97A") { return this.box(x, y, z, 6, 3, 2.4, c).box(x, y, z, 1.4, 3, 2.5, "#DDE2E6").box(x + 4.6, y, z, 1.4, 3, 2.5, "#DDE2E6"); }
  led(x, y, z, c) { return this.box(x, y, z, 4, 3, 2, c); }
  svg(pad = 14, square = true) {
    let [x0, y0, x1, y1] = this.b;
    x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    let w = x1 - x0, h = y1 - y0;
    if (square) { const s = Math.max(w, h); x0 -= (s - w) / 2; y0 -= (s - h) / 2; w = h = s; }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0.toFixed(1)} ${y0.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}">${this.out.join("")}</svg>\n`;
  }
}

// Gull-wing package: pins on two or four sides
function gullwing(s, x, y, w, d, h, nx, ny, { lead = 9, pw = 4 } = {}) {
  const M = "#C8CFD6";
  s.shadow(x - lead, y - lead, w + 2 * lead, d + 2 * lead, 5);
  const foot = (px, py, side) => {
    if (side === "n") s.box(px, py - lead, 0, pw, lead, 1.6, M).box(px, py - 3, 0, pw, 3, h * 0.5, M);
    if (side === "w") s.box(px - lead, py, 0, lead, pw, 1.6, M).box(px - 3, py, 0, 3, pw, h * 0.5, M);
    if (side === "s") s.box(px, py, 0, pw, 3, h * 0.5, M).box(px, py + 3, 0, pw, lead - 3, 1.6, M);
    if (side === "e") s.box(px, py, 0, 3, pw, h * 0.5, M).box(px + 3, py, 0, lead - 3, pw, 1.6, M);
  };
  const at = (n, len, i) => (len / n) * (i + 0.5) - pw / 2;
  for (let i = 0; i < nx; i++) foot(x + at(nx, w, i), y, "n");
  for (let i = 0; i < ny; i++) foot(x, y + at(ny, d, i), "w");
  s.box(x, y, 2, w, d, h, "#2B333D").disc(x + 9, y + 9, h + 2, 3, "#5E6975");
  for (let i = 0; i < nx; i++) foot(x + at(nx, w, i), y + d, "s");
  for (let i = 0; i < ny; i++) foot(x + w, y + at(ny, d, i), "e");
  return s;
}

export const parts = {
  devkit(s = new Scene(), x = 0, y = 0) {
    s.pcb(x, y, 118, 58, "#1B4A6B");
    s.header(x + 14, y + 2, 3, 19, "x", 4.8, 7);
    s.trace([[x + 60, y + 14], [x + 72, y + 14], [x + 78, y + 20]], "#3E7396").trace([[x + 60, y + 40], [x + 74, y + 40], [x + 82, y + 34]], "#3E7396");
    s.box(x + 1, y + 14, 3, 14, 30, 2, "#26303A").line([[x + 4, y + 18, 5], [x + 11, y + 18, 5], [x + 11, y + 23, 5], [x + 4, y + 23, 5], [x + 4, y + 28, 5], [x + 11, y + 28, 5], [x + 11, y + 33, 5], [x + 4, y + 33, 5], [x + 4, y + 39, 5], [x + 11, y + 39, 5]], "#D9B25C", 1.4);
    s.box(x + 15, y + 14, 3, 38, 30, 7, "#C6CED6", "#DCE2E7");
    s.chip(x + 66, y + 22, 3, 15, 15, 4).smd(x + 86, y + 15, 3).smd(x + 86, y + 22, 3, "#4A5560");
    s.box(x + 94, y + 12, 3, 8, 7, 3, "#C6CED6").box(x + 96, y + 13.5, 6, 4, 4, 2, "#26303A");
    s.box(x + 94, y + 40, 3, 8, 7, 3, "#C6CED6").box(x + 96, y + 41.5, 6, 4, 4, 2, "#26303A");
    s.box(x + 107, y + 21, 3, 14, 16, 6, "#B9C2CB", "#D5DBE1").led(x + 86, y + 34, 3, "#D94343");
    return s.header(x + 14, y + 51, 3, 19, "x", 4.8, 7);
  },
  uno(s = new Scene(), x = 0, y = 0) {
    s.pcb(x, y, 134, 104, "#0E6E78");
    s.header(x + 40, y + 3, 3, 10, "x", 4.7, 11).header(x + 91, y + 3, 3, 8, "x", 4.7, 11);
    s.box(x - 9, y + 16, 3, 38, 28, 21, "#BFC7CF", "#D9DFE4").box(x - 9.5, y + 22, 7, 1, 16, 13, "#7C8791");
    s.trace([[x + 48, y + 24], [x + 60, y + 24], [x + 70, y + 34], [x + 88, y + 34]], "#3A939B").trace([[x + 48, y + 30], [x + 56, y + 30], [x + 66, y + 40], [x + 92, y + 40]], "#3A939B").trace([[x + 102, y + 22], [x + 102, y + 36], [x + 108, y + 42]], "#3A939B");
    s.chip(x + 36, y + 24, 3, 14, 14, 3).box(x + 56, y + 46, 3, 5, 9, 5, "#C6CED6").smd(x + 110, y + 26, 3).led(x + 118, y + 26, 3, "#F0B429").led(x + 118, y + 34, 3, "#3CA66B");
    s.cyl(x + 42, y + 68, 3, 6, 11, "#AEB8C1", "#D8DEE3").cyl(x + 42, y + 84, 3, 6, 11, "#AEB8C1", "#D8DEE3");
    s.box(x - 4, y + 72, 3, 32, 22, 18, "#262E37");
    for (let i = 0; i < 14; i++) s.box(x + 64 + i * 4.4, y + 62, 3, 1.8, 2, 5, "#C8CFD6");
    s.box(x + 62, y + 64, 4, 64, 15, 9, "#2B333D").disc(x + 66, y + 71.5, 13, 2, "#5E6975");
    for (let i = 0; i < 14; i++) s.box(x + 64 + i * 4.4, y + 79, 3, 1.8, 2, 5, "#C8CFD6");
    return s.header(x + 56, y + 95, 3, 8, "x", 4.7, 11).header(x + 99, y + 95, 3, 6, "x", 4.7, 11);
  },
  sbc(s = new Scene(), x = 0, y = 0) {
    s.pcb(x, y, 150, 100, "#1F7B55");
    s.header(x + 14, y + 3, 3, 20, "x", 4.6, 9).header(x + 14, y + 7.6, 3, 20, "x", 4.6, 9);
    s.trace([[x + 24, y + 24], [x + 34, y + 24], [x + 42, y + 32]], "#55A681").trace([[x + 84, y + 46], [x + 96, y + 46], [x + 104, y + 38]], "#55A681").trace([[x + 84, y + 54], [x + 104, y + 54]], "#55A681");
    s.box(x + 14, y + 34, 3, 18, 20, 5, "#C6CED6", "#DCE2E7").box(x + 46, y + 32, 3, 30, 30, 5, "#BFC7CF", "#DCE2E7").box(x + 84, y + 26, 3, 14, 22, 4, "#2B333D").chip(x + 100, y + 58, 3, 14, 14, 3);
    s.smd(x + 36, y + 66, 3).smd(x + 46, y + 70, 3, "#4A5560").smd(x + 80, y + 66, 3).led(x + 5, y + 74, 3, "#D94343").led(x + 5, y + 80, 3, "#3CA66B");
    s.box(x + 118, y + 6, 3, 38, 24, 24, "#BFC7CF", "#D9DFE4").box(x + 156, y + 9, 7, 0.6, 18, 7, "#1769AA").box(x + 156, y + 9, 17, 0.6, 18, 7, "#1769AA");
    s.box(x + 118, y + 36, 3, 38, 24, 24, "#BFC7CF", "#D9DFE4").box(x + 156, y + 39, 7, 0.6, 18, 7, "#2B333D").box(x + 156, y + 39, 17, 0.6, 18, 7, "#2B333D");
    s.box(x + 114, y + 67, 3, 42, 26, 21, "#BFC7CF", "#D9DFE4").box(x + 156, y + 71, 7, 0.6, 18, 13, "#2B333D");
    s.box(x + 12, y + 90, 3, 16, 13, 6, "#BFC7CF", "#D9DFE4").box(x + 40, y + 90, 3, 14, 13, 6, "#BFC7CF", "#D9DFE4").box(x + 64, y + 90, 3, 14, 13, 6, "#BFC7CF", "#D9DFE4");
    return s.cyl(x + 96, y + 93, 3, 5, 9, "#2B333D");
  },
  lga(s = new Scene(), x = 0, y = 0) {
    s.shadow(x, y, 84, 84, 6).box(x, y, 0, 84, 84, 10, "#2F7D62", "#3B8F72");
    for (let i = 0; i < 4; i++) s.box(x + 12 + i * 17, y + 83, 1, 9, 1.6, 6, "#E2B65A").box(x + 83, y + 12 + i * 17, 1, 1.6, 9, 6, "#E2B65A");
    s.box(x + 5, y + 5, 10, 74, 74, 22, "#C3CBD3", "#E3E8EC");
    s.poly([[x + 10, y + 10, 32], [x + 74, y + 10, 32], [x + 74, y + 74, 32], [x + 10, y + 74, 32]], "none", ' stroke="#CCD4DB" stroke-width="1"');
    return s.disc(x + 22, y + 22, 32, 4.5, "#38424D", ' stroke="#AEB8C1" stroke-width="1.4"');
  },
  qfn(s = new Scene(), x = 0, y = 0) {
    s.shadow(x, y, 92, 92, 6).box(x, y, 0, 92, 92, 5, "#AEB8C1");
    for (let i = 0; i < 7; i++) s.box(x + 11 + i * 11, y + 91, 0.5, 6, 2.4, 5, "#E2B65A").box(x + 91, y + 11 + i * 11, 0.5, 2.4, 6, 5, "#E2B65A");
    s.box(x, y, 5, 92, 92, 13, "#2B333D").disc(x + 13, y + 13, 18, 4, "#5E6975");
    for (const r of [12, 21, 30]) { const pts = []; for (let a = -50; a <= 50; a += 10) pts.push([x + 40 + r * Math.cos((a * Math.PI) / 180), y + 48 + r * Math.sin((a * Math.PI) / 180), 18]); s.line(pts, "#F59A00", 2.6); }
    return s.disc(x + 40, y + 48, 18, 3.4, "#F59A00");
  },
  vssop: (s = new Scene()) => { gullwing(s, 0, 0, 74, 74, 18, 5, 0, { lead: 15, pw: 6 }); return s.line([[20, 46, 20], [28, 46, 20], [28, 38, 20], [36, 38, 20], [36, 30, 20], [44, 30, 20], [44, 38, 20], [52, 38, 20], [52, 46, 20], [60, 46, 20]], "#6FB1E0", 2.2); },
  lqfp: (s = new Scene()) => { gullwing(s, 0, 0, 100, 100, 13, 12, 12, { lead: 12, pw: 4 }); return s.poly([[32, 32, 15], [68, 32, 15], [68, 68, 15], [32, 68, 15]], "none", ' stroke="#5E6975" stroke-width="1.4"'); },
  htssop: (s = new Scene()) => { gullwing(s, 0, 0, 128, 62, 14, 14, 0, { lead: 13, pw: 4 }); return s.line([[42, 42, 16], [54, 42, 16], [54, 22, 16], [66, 22, 16], [66, 42, 16], [78, 42, 16], [78, 22, 16], [90, 22, 16]], "#F59A00", 2.2); },
  sot223(s = new Scene(), x = 0, y = 0) {
    s.shadow(x, y - 18, 96, 88, 6).box(x + 24, y - 20, 0, 48, 20, 5, "#C8CFD6").box(x + 24, y - 5, 0, 48, 6, 14, "#C8CFD6");
    s.box(x, y, 4, 96, 50, 24, "#2B333D").disc(x + 10, y + 40, 28, 3, "#5E6975");
    for (const px of [10, 41, 72]) s.box(x + px, y + 50, 4, 14, 4, 12, "#C8CFD6").box(x + px, y + 54, 0, 14, 14, 5, "#C8CFD6");
    return s;
  },
  sot23(s = new Scene()) { gullwing(s, 0, 0, 86, 46, 18, 4, 0, { lead: 15, pw: 9 }); return s.line([[30, 23, 20], [38, 23, 20], [41, 15, 20], [47, 31, 20], [53, 15, 20], [56, 23, 20], [64, 23, 20]], "#6FB1E0", 2.2); },
  htssop16: (s = new Scene()) => { gullwing(s, 0, 0, 92, 72, 14, 8, 0, { lead: 13, pw: 5 }); return s.disc(33, 38, 16, 11, "none", ' stroke="#F59A00" stroke-width="2.2"').disc(64, 38, 16, 11, "none", ' stroke="#F59A00" stroke-width="2.2"'); },
  soic: (s = new Scene()) => { gullwing(s, 0, 0, 116, 78, 24, 8, 0, { lead: 15, pw: 6 }); for (let i = 0; i < 8; i++) s.line([[27 + i * 9, 32, 26], [27 + i * 9, 48, 26]], i % 3 ? "#5E6975" : "#6FB1E0", 2.4); return s; },
  qfn56(s = new Scene(), x = 0, y = 0) {
    s.shadow(x, y, 96, 96, 6).box(x, y, 0, 96, 96, 4, "#AEB8C1");
    for (let i = 0; i < 14; i++) s.box(x + 7 + i * 6, y + 95, 0.5, 3.4, 2, 4, "#E2B65A").box(x + 95, y + 7 + i * 6, 0.5, 2, 3.4, 4, "#E2B65A");
    s.box(x, y, 4, 96, 96, 11, "#2B333D").disc(x + 12, y + 12, 15, 3.6, "#5E6975");
    for (const o of [0, 27]) s.poly([[x + 24 + o, y + 36, 15], [x + 45 + o, y + 36, 15], [x + 45 + o, y + 62, 15], [x + 24 + o, y + 62, 15]], "none", ' stroke="#6FB1E0" stroke-width="2"');
    return s;
  },
  son(s = new Scene(), x = 0, y = 0) {
    s.shadow(x, y, 84, 84, 6).box(x, y, 0, 84, 84, 4, "#AEB8C1");
    for (let i = 0; i < 3; i++) s.box(x + 9 + i * 26, y + 83, 0.5, 13, 2.4, 5, "#E2B65A");
    s.box(x, y, 4, 84, 84, 20, "#2B333D").disc(x + 13, y + 13, 24, 4, "#5E6975");
    return s.line([[x + 44, y + 22, 24], [x + 44, y + 52, 24]], "#F59A00", 4).disc(x + 44, y + 58, 24, 7, "#F59A00");
  },
  to263(s = new Scene(), x = 0, y = 0) {
    s.shadow(x, y - 16, 100, 122, 6).box(x + 4, y - 20, 0, 92, 22, 5, "#C8CFD6").box(x, y, 2, 100, 78, 34, "#2B333D");
    s.line([[x + 22, y + 48, 36], [x + 36, y + 48, 36], [x + 36, y + 28, 36], [x + 54, y + 28, 36], [x + 54, y + 48, 36], [x + 78, y + 48, 36]], "#F59A00", 2.6);
    for (let i = 0; i < 5; i++) s.box(x + 7 + i * 19.5, y + 78, 3, 8, 6, 14, "#C8CFD6").box(x + 7 + i * 19.5, y + 84, 0, 8, 20, 5, "#C8CFD6");
    return s;
  },
  module(s = new Scene(), x = 0, y = 0) {
    s.shadow(x, y, 122, 86, 6).box(x, y, 0, 122, 86, 3, "#26303A", "#2F3A46");
    const a = []; for (let i = 0; i < 6; i++) a.push([x + (i % 2 ? 20 : 6), y + 10 + i * 13, 3], [x + (i % 2 ? 20 : 6), y + 10 + (i + 1) * 13 - (i === 5 ? 13 : 0), 3]);
    s.line(a, "#D9B25C", 2.4);
    for (let i = 0; i < 14; i++) s.box(x + 30 + i * 6.2, y + 85, 0.4, 3.6, 1.6, 3, "#E2B65A");
    for (let i = 0; i < 10; i++) s.box(x + 121, y + 12 + i * 6.4, 0.4, 1.6, 3.6, 3, "#E2B65A");
    return s.box(x + 30, y + 6, 3, 84, 74, 10, "#C6CED6", "#DCE2E7").poly([[x + 37, y + 13, 13], [x + 107, y + 13, 13], [x + 107, y + 73, 13], [x + 37, y + 73, 13]], "none", ' stroke="#C3CBD3" stroke-width="1.4"');
  },
  pico(s = new Scene(), x = 0, y = 0) {
    s.pcb(x, y, 132, 55, "#1F7B55", 2.6);
    for (let i = 0; i < 20; i++) for (const py of [3.5, 51.5]) s.disc(x + 11 + i * 5.8, y + py, 2.6, 1.7, "#E2B65A").disc(x + 11 + i * 5.8, y + py, 2.6, 0.8, "#26303A");
    s.trace([[x + 80, y + 20], [x + 92, y + 20], [x + 100, y + 14]], "#55A681", 2.6).trace([[x + 80, y + 34], [x + 94, y + 34], [x + 102, y + 41]], "#55A681", 2.6);
    s.box(x + 34, y + 12, 2.6, 9, 9, 3, "#E8EDF1").chip(x + 34, y + 30, 2.6, 13, 11, 3).chip(x + 58, y + 17, 2.6, 21, 21, 4).smd(x + 88, y + 24, 2.6).smd(x + 98, y + 24, 2.6, "#4A5560").led(x + 22, y + 10, 2.6, "#3CA66B");
    return s.box(x - 4, y + 19, 2.6, 17, 17, 7, "#B9C2CB", "#D5DBE1").box(x - 4.6, y + 22, 4.4, 0.6, 11, 3, "#26303A");
  },
  nano(s = new Scene(), x = 0, y = 0) {
    s.pcb(x, y, 124, 50, "#0E6E78").header(x + 14, y + 1.5, 3, 15, "x", 6.4, 5);
    s.box(x - 5, y + 15, 3, 21, 20, 11, "#B9C2CB", "#D5DBE1").box(x - 5.6, y + 18, 6, 0.6, 14, 6, "#26303A");
    s.box(x + 30, y + 19, 3, 11, 12, 4, "#C6CED6").disc(x + 35.5, y + 25, 7, 3, "#F4F6F8");
    s.chip(x + 58, y + 14, 3, 23, 23, 4).smd(x + 90, y + 15, 3).smd(x + 90, y + 23, 3, "#4A5560").led(x + 48, y + 16, 3, "#F0B429").led(x + 48, y + 24, 3, "#3CA66B").led(x + 48, y + 32, 3, "#D94343");
    for (let i = 0; i < 6; i++) s.disc(x + 106 + (i % 2) * 6, y + 18 + Math.floor(i / 2) * 6, 3, 1.8, "#E2B65A");
    return s.header(x + 14, y + 42, 3, 15, "x", 6.4, 5);
  },
  motor(s = new Scene(), x = 0, y = 0) {
    s.shadow(x, y, 80, 80, 8).box(x, y, 0, 80, 80, 14, "#AEB8C1").box(x, y, 14, 80, 80, 34, "#2B333D").box(x, y, 48, 80, 80, 14, "#AEB8C1", "#CBD2D9");
    for (const [a, b] of [[10, 10], [70, 10], [10, 70], [70, 70]]) s.disc(x + a, y + b, 62, 3.6, "#5E6975");
    return s.cyl(x + 40, y + 40, 62, 21, 4, "#C3CBD3", "#DCE2E7").cyl(x + 40, y + 40, 66, 5, 34, "#C3CBD3", "#EEF1F4");
  },
  meter(s = new Scene(), x = 0, y = 0) {
    s.shadow(x, y, 120, 70, 6).box(x, y, 0, 120, 70, 20, "#F0A018").box(x + 6, y + 6, 20, 108, 58, 3, "#26303A");
    s.box(x + 12, y + 13, 23, 38, 44, 1, "#B9D3C4", "#CBE0D3").line([[x + 18, y + 48, 24], [x + 26, y + 40, 24], [x + 32, y + 44, 24], [x + 40, y + 22, 24], [x + 44, y + 30, 24]], "#1D4D3A", 2);
    s.cyl(x + 74, y + 35, 23, 14, 7, "#4A5560", "#5E6975").line([[x + 74, y + 35, 30], [x + 74, y + 22, 30]], "#fff", 2.4);
    for (const [dy, c] of [[17, "#D94343"], [35, "#E8EDF1"], [53, "#1769AA"]]) s.disc(x + 103, y + dy, 23, 4.6, c).disc(x + 103, y + dy, 23, 2.2, "#11181F");
    return s;
  },
  antenna(s = new Scene()) {
    s.pcb(0, 0, 90, 66, "#1B4A6B").box(16, 16, 3, 32, 32, 6, "#C6CED6", "#DCE2E7").header(2, 8, 3, 10, "y", 5, 7).smd(56, 18, 3).smd(56, 26, 3, "#4A5560").trace([[56, 40], [66, 40], [74, 33]], "#3E7396");
    return s.cyl(78, 33, 3, 6, 9, "#E2B65A").cyl(78, 33, 12, 4.4, 84, "#465361");
  },
};

// Computer parts. A ring is a circle standing upright: on the front (y fixed) or on the side (x fixed).
export const ring = (s, on, x, y, z, r, fill, extra = "") => s.poly(Array.from({ length: 40 }, (_, i) => { const a = (i / 20) * Math.PI, u = r * Math.cos(a), v = r * Math.sin(a); return on === "front" ? [x + u, y, z + v] : [x, y + u, z + v]; }), fill, extra);
const fanFace = (s, on, x, y, z, r, blade = "#3A4550") => {
  ring(s, on, x, y, z, r, "#151B21");
  for (let i = 0; i < 9; i++) {
    const at = (a, d) => { const u = d * Math.cos(a), v = d * Math.sin(a); return on === "front" ? [x + u, y, z + v] : [x, y + u, z + v]; }, a = (i / 9) * 2 * Math.PI;
    s.poly([at(a, r * 0.25), at(a + 0.18, r * 0.9), at(a + 0.6, r * 0.92), at(a + 0.55, r * 0.25)], blade);
  }
  return ring(s, on, x, y, z, r * 0.32, "#5E6975");
};
// The same fan lying flat
const flatFan = (s, x, y, z, r) => {
  s.disc(x, y, z, r, "#151B21");
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 2 * Math.PI, at = (b, d) => [x + d * Math.cos(b), y + d * Math.sin(b), z]; s.poly([at(a, r * 0.25), at(a + 0.18, r * 0.9), at(a + 0.6, r * 0.92), at(a + 0.55, r * 0.25)], "#46525E"); }
  return s.disc(x, y, z, r * 0.32, "#6B7783");
};
Object.assign(parts, {
  cpu(s = new Scene(), x = 0, y = 0, z = 0) {
    if (!z) s.shadow(x, y, 80, 80, 5);
    s.box(x, y, z, 80, 80, 4, "#2F6F58");
    for (let i = 0; i < 9; i++) for (const d of [3, 74]) s.smd(x + 6 + i * 8, y + d, z + 4, i % 2 ? "#4A5560" : "#C9A97A");
    return s.box(x + 9, y + 11, z + 4, 62, 58, 7, "#C3CBD3", "#DCE2E7").poly([[x + 16, y + 18, z + 11], [x + 64, y + 18, z + 11], [x + 64, y + 62, z + 11], [x + 16, y + 62, z + 11]], "none", ' stroke="#B4BEC7" stroke-width="1.2"');
  },
  motherboard(s = new Scene(), x = 0, y = 0) {
    s.pcb(x, y, 170, 170, "#26313C", 4);
    s.trace([[x + 60, y + 96], [x + 90, y + 96], [x + 100, y + 106]], "#46586A", 4).trace([[x + 60, y + 101], [x + 86, y + 101], [x + 96, y + 111]], "#46586A", 4);
    s.box(x + 4, y + 8, 4, 22, 74, 24, "#B9C2CB", "#D5DBE1").box(x + 32, y + 12, 4, 14, 60, 18, "#8794A0", "#A9B4BE").box(x + 52, y + 6, 4, 56, 12, 16, "#8794A0", "#A9B4BE");
    s.box(x + 56, y + 28, 4, 46, 46, 4, "#E8EDF1", "#F4F6F8").box(x + 61, y + 33, 8, 36, 36, 4, "#C3CBD3", "#DCE2E7");
    for (let i = 0; i < 4; i++) s.box(x + 116 + i * 9, y + 10, 4, 5, 80, 9, i % 2 ? "#5E6975" : "#1B232B");
    s.box(x + 158, y + 24, 4, 8, 34, 9, "#1B232B").box(x + 14, y + 104, 4, 104, 7, 9, "#8794A0", "#C3CBD3").box(x + 20, y + 120, 4, 62, 14, 4, "#7D8A96", "#9CA8B3").box(x + 14, y + 146, 4, 104, 7, 9, "#1B232B");
    return s.box(x + 126, y + 116, 4, 32, 32, 6, "#7D8A96", "#A9B4BE").box(x + 160, y + 112, 4, 7, 14, 8, "#1769AA").box(x + 160, y + 130, 4, 7, 14, 8, "#1769AA").cyl(x + 100, y + 128, 4, 6, 3, "#C3CBD3", "#E8EDF1");
  },
  ram(s = new Scene()) {
    s.shadow(0, 0, 190, 8, 6).box(0, 2, 0, 190, 3, 14, "#2F6F58");
    for (let i = 0; i < 38; i++) if (i !== 20) s.poly([[2 + i * 4.9, 5.1, 0], [5 + i * 4.9, 5.1, 0], [5 + i * 4.9, 5.1, 7], [2 + i * 4.9, 5.1, 7]], "#E2B65A");
    s.box(0, 0, 13, 190, 9, 40, "#2B333D").poly([[14, 9.1, 20], [176, 9.1, 20], [168, 9.1, 46], [22, 9.1, 46]], "#3A4550");
    for (let i = 0; i < 6; i++) s.poly([[40 + i * 20, 9.2, 24], [48 + i * 20, 9.2, 24], [54 + i * 20, 9.2, 42], [46 + i * 20, 9.2, 42]], "#56636F");
    return s;
  },
  "graphics-card"(s = new Scene()) {
    s.shadow(0, 0, 200, 96, 7).box(0, 4, 0, 200, 92, 4, "#1F2B36").box(20, 92, -5, 90, 8, 4, "#E2B65A").box(0, 0, 4, 200, 92, 26, "#2B333D", "#36414C");
    flatFan(s, 54, 46, 30, 38); flatFan(s, 146, 46, 30, 38);
    s.box(168, 88, 18, 22, 5, 10, "#11181F").box(-5, -4, -4, 5, 104, 40, "#B9C2CB", "#D5DBE1");
    return s.line([[96, 4, 30], [104, 4, 30], [104, 88, 30], [96, 88, 30], [96, 4, 30]], "#56636F", 1.4);
  },
  "m2-ssd"(s = new Scene()) {
    s.shadow(0, 0, 160, 44, 4).box(0, 0, 0, 160, 44, 3, "#1E3A34").disc(158, 22, 3, 5, "#D3A648").disc(158, 22, 3, 3, "#E8EDF1");
    for (let i = 0; i < 14; i++) if (i !== 10) s.poly([[0, 2 + i * 3, 3.1], [9, 2 + i * 3, 3.1], [9, 4 + i * 3, 3.1], [0, 4 + i * 3, 3.1]], "#E2B65A");
    return s.chip(18, 9, 3, 26, 26, 4).chip(58, 5, 3, 38, 34, 5).chip(104, 5, 3, 38, 34, 5).smd(47, 10, 3).smd(47, 17, 3, "#4A5560").smd(47, 28, 3);
  },
  "hard-drive"(s = new Scene()) {
    s.shadow(0, 0, 146, 102, 6).box(0, 0, 0, 146, 102, 22, "#8794A0", "#C6CED6").poly([[8, 8, 22.1], [138, 8, 22.1], [138, 94, 22.1], [8, 94, 22.1]], "#D5DBE1", ' stroke="#AEB8C1" stroke-width="1.4"');
    s.disc(56, 51, 22.2, 37, "#C6CED6", ' stroke="#AEB8C1" stroke-width="1.4"').disc(56, 51, 22.2, 11, "#AEB8C1").disc(56, 51, 22.2, 5, "#DCE2E7");
    s.poly([[100, 26, 22.3], [130, 26, 22.3], [130, 76, 22.3], [100, 76, 22.3]], "#fff"); for (let i = 0; i < 5; i++) s.line([[105, 34 + i * 8, 22.4], [125 - (i % 2) * 6, 34 + i * 8, 22.4]], "#8FA0AF", 1.6);
    for (const [a, b] of [[6, 6], [140, 6], [6, 96], [140, 96]]) s.disc(a, b, 22.2, 2.6, "#5E6975");
    return s;
  },
  psu(s = new Scene()) {
    s.shadow(0, 0, 130, 120, 7).box(0, 0, 0, 130, 120, 70, "#2B333D", "#36414C"); flatFan(s, 65, 60, 70.1, 50);
    for (let i = 1; i < 5; i++) s.disc(65, 60, 70.2, i * 11, "none", ' stroke="#8794A0" stroke-width="1.6"');
    s.poly([[14, 120.1, 16], [52, 120.1, 16], [52, 120.1, 50], [14, 120.1, 50]], "#11181F"); for (const u of [24, 33, 42]) s.poly([[u - 1.5, 120.2, 26], [u + 1.5, 120.2, 26], [u + 1.5, 120.2, 38], [u - 1.5, 120.2, 38]], "#C3CBD3");
    s.poly([[64, 120.1, 24], [82, 120.1, 24], [82, 120.1, 44], [64, 120.1, 44]], "#11181F").poly([[67, 120.2, 27], [79, 120.2, 27], [79, 120.2, 41], [67, 120.2, 41]], "#D94343");
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) s.poly([[130.1, 14 + i * 25, 14 + j * 24], [130.1, 32 + i * 25, 14 + j * 24], [130.1, 32 + i * 25, 28 + j * 24], [130.1, 14 + i * 25, 28 + j * 24]], "#0E1419");
    return s;
  },
  "pc-case"(s = new Scene()) {
    s.shadow(0, 0, 84, 170, 8).box(4, 4, 0, 76, 162, 6, "#11181F").box(0, 0, 6, 84, 170, 176, "#2B333D", "#36414C");
    s.poly([[84.1, 10, 50], [84.1, 160, 50], [84.1, 160, 174], [84.1, 10, 174]], "#4A6478").poly([[84.2, 26, 66], [84.2, 112, 66], [84.2, 112, 164], [84.2, 26, 164]], "#26313C");
    s.poly([[84.3, 60, 116], [84.3, 92, 116], [84.3, 92, 148], [84.3, 60, 148]], "#C3CBD3").poly([[84.3, 30, 84], [84.3, 134, 84], [84.3, 134, 98], [84.3, 30, 98]], "#8794A0").poly([[84.3, 98, 112], [84.3, 102, 112], [84.3, 102, 158], [84.3, 98, 158]], "#E07B2C").poly([[84.3, 106, 112], [84.3, 110, 112], [84.3, 110, 158], [84.3, 106, 158]], "#E07B2C");
    s.poly([[84.4, 10, 130], [84.4, 10, 174], [84.4, 66, 174]], "#fff", ' opacity=".1"');
    s.poly([[8, 170.1, 52], [76, 170.1, 52], [76, 170.1, 174], [8, 170.1, 174]], "#1B232B"); fanFace(s, "front", 42, 170.2, 142, 28, "#5B7C94"); fanFace(s, "front", 42, 170.2, 82, 28, "#5B7C94");
    return s.poly([[8, 170.1, 14], [76, 170.1, 14], [76, 170.1, 44], [8, 170.1, 44]], "#E07B2C").disc(20, 150, 182.1, 4, "#5E6975").disc(34, 150, 182.1, 2.4, "#11181F").disc(44, 150, 182.1, 2.4, "#11181F");
  },
  "cpu-cooler"(s = new Scene()) {
    s.shadow(0, 0, 112, 60, 6).box(30, 14, 0, 52, 32, 8, "#C3CBD3", "#DCE2E7");
    for (const u of [36, 48, 60, 72]) s.box(u, 24, 8, 5, 5, 26, "#C77B4A");
    for (let i = 0; i < 24; i++) s.box(0, 0, 30 + i * 5, 112, 36, 2.4, "#5E6975", "#7D8A96");
    for (const u of [22, 44, 66, 88]) s.cyl(u, 18, 150, 4, 5, "#C77B4A", "#E0A079");
    s.box(-2, 36, 34, 116, 22, 114, "#222A33"); fanFace(s, "front", 56, 58.1, 91, 52);
    for (const [a, b] of [[6, 42], [106, 42], [6, 140], [106, 140]]) ring(s, "front", a, 58.1, b, 3, "#5E6975");
    return s;
  },
  "case-fan"(s = new Scene()) {
    s.shadow(0, 0, 120, 26, 6).box(0, 0, 0, 120, 26, 120, "#222A33"); fanFace(s, "front", 60, 26.1, 60, 55);
    for (const [a, b] of [[8, 8], [112, 8], [8, 112], [112, 112]]) ring(s, "front", a, 26.1, b, 4, "#E8EDF1");
    return s.line([[120, 13, 10], [134, 13, 3], [148, 30, 2], [146, 52, 2]], "#11181F", 3.4).box(140, 52, 0, 12, 14, 6, "#11181F");
  },
  monitor(s = new Scene()) {
    s.shadow(48, 0, 84, 58, 5).box(48, 0, 0, 84, 58, 4, "#8794A0", "#AEB8C1").box(82, 18, 4, 16, 8, 44, "#7D8A96").box(0, 26, 34, 180, 9, 104, "#222A33");
    s.poly([[4, 35.1, 42], [176, 35.1, 42], [176, 35.1, 134], [4, 35.1, 134]], "#1D5E94").poly([[4, 35.2, 42], [176, 35.2, 42], [176, 35.2, 74], [120, 35.2, 92], [72, 35.2, 66], [4, 35.2, 88]], "#2F86C6");
    return ring(s, "front", 138, 35.2, 112, 9, "#F2C04E").poly([[4, 35.3, 134], [84, 35.3, 134], [36, 35.3, 42], [4, 35.3, 42]], "#fff", ' opacity=".08"');
  },
  keyboard(s = new Scene()) {
    s.shadow(0, 0, 216, 74, 5).box(0, 0, 0, 216, 74, 8, "#2B333D", "#1F262E");
    const key = (x, y, w, d = 8) => s.box(x, y, 8, w, d, 4, "#46525E", "#5E6975");
    for (let r = 0; r < 6; r++) {
      const y = 6 + r * 11 + (r ? 1 : -1);
      if (r < 5) for (let i = 0; i < 14; i++) key(6 + i * 10, y, 8); else { key(6, y, 13); key(22, y, 13); key(38, y, 62); key(103, y, 13); key(119, y, 25); }
      if (r !== 3) for (let i = 0; i < 3; i++) if (r !== 4 || i === 1) key(152 + i * 9, y, 7);
      if (r) for (let i = 0; i < 4; i++) key(182 + i * 8, y, 6);
    }
    return s;
  },
  mouse(s = new Scene()) {
    const shape = (k, z, dy = 0) => Array.from({ length: 48 }, (_, i) => { const a = (i / 24) * Math.PI, c = Math.cos(a), t = Math.sin(a); return [32 + 31 * k * Math.sign(c) * Math.abs(c) ** 0.8, 52 + dy + 50 * k * Math.sign(t) * Math.abs(t) ** 0.85, z]; });
    s.poly(shape(1, 0).map(([a, b]) => [a + 6, b + 6, 0]), "#0B2239", ' opacity=".13"');
    for (let i = 0; i <= 26; i++) { const h = i / 26; s.poly(shape(Math.sqrt(1 - (h * 0.93) ** 2.4), 4 + h * 32, -h * 7), i < 9 ? shade("#222A33", h * 0.2) : shade("#4A5560", (h - 0.35) * 0.3)); }
    return s.line([[32, 96, 20], [32, 86, 29], [32, 74, 34], [32, 60, 36.6]], "#151B21", 1.8).line([[32, 86, 30], [32, 75, 35]], "#151B21", 7).line([[32, 85, 31], [32, 76, 35.6]], "#AEB8C1", 3.6);
  },
  webcam(s = new Scene()) {
    s.shadow(12, 6, 60, 46, 5).box(16, 6, 0, 52, 44, 6, "#222A33").box(30, 10, 6, 24, 12, 26, "#2B333D").box(0, 6, 30, 84, 24, 38, "#2B333D", "#46525E");
    ring(s, "front", 42, 30.1, 49, 17, "#11181F"); ring(s, "front", 42, 30.2, 49, 13, "#3A4550"); ring(s, "front", 42, 30.3, 49, 8, "#0B1A26"); ring(s, "front", 39, 30.4, 52, 2.6, "#7FA9C6");
    ring(s, "front", 70, 30.2, 49, 2, "#3CA66B"); for (let i = 0; i < 4; i++) s.line([[10, 30.2, 43 + i * 4], [18, 30.2, 43 + i * 4]], "#77818C", 1.6);
    return s.line([[42, 4, 12], [42, -20, 3], [70, -34, 1], [104, -26, 1]], "#222A33", 3.4);
  },
  headset(s = new Scene()) {
    s.poly(Array.from({ length: 40 }, (_, i) => [46 + 62 * Math.cos((i / 20) * Math.PI), 30 + 30 * Math.sin((i / 20) * Math.PI), 0]), "#0B2239", ' opacity=".1"');
    const cup = (x, far) => { for (let i = 0; i <= 18; i++) ring(s, "side", x + i, 24, 34, far ? 27 - Math.abs(i - 9) * 0.25 : 27 - i * 0.12, i < 9 ? "#151B21" : "#2B333D"); return ring(s, "side", x + 18.2, 24, 34, 23, far ? "#151B21" : "#3A4550"); };
    cup(-10, true);
    const band = Array.from({ length: 31 }, (_, i) => { const a = Math.PI - (i / 30) * Math.PI; return [47 + 52 * Math.cos(a), 24, 52 + 66 * Math.sin(a)]; });
    s.line(band, "#222A33", 13).line(band.slice(4, -4), "#46525E", 6); cup(86, false); ring(s, "side", 104.4, 24, 34, 9, "#5E6975");
    return s.line([[104, 30, 26], [100, 62, 8], [84, 86, 6]], "#222A33", 4).line([[88, 81, 6], [80, 90, 6]], "#11181F", 10);
  },
});
export const pair = (a, b, dx, dy) => { const s = new Scene(), one = parts[a](), two = parts[b](); const w = one.b[2] - one.b[0]; s.out.push(`<g>${one.out.join("")}</g>`, `<g transform="translate(${w * dx} ${w * dy})">${two.out.join("")}</g>`); s.b = [Math.min(one.b[0], two.b[0] + w * dx), Math.min(one.b[1], two.b[1] + w * dy), Math.max(one.b[2], two.b[2] + w * dx), Math.max(one.b[3], two.b[3] + w * dy)]; return s; };
