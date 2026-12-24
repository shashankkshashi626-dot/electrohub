// node scripts/project-pictures.mjs: draws the pictures of the sample projects in db/seed/projects.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { root } from "./lib.mjs";
import { parts, ring, Scene } from "./scene.mjs";

const SEG = { a: [0, 2, 1, 2], b: [1, 1, 1, 2], c: [1, 0, 1, 1], d: [0, 0, 1, 0], e: [0, 0, 0, 1], f: [0, 1, 0, 2], g: [0, 1, 1, 1] };
const DIGIT = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg", "abcdfg"];
/** Writes digits on a surface. `at` turns a position on that surface into a point in space. */
const digits = (s, at, text, u, v, size, color, w = 2.4) => {
  for (const ch of text) {
    if (ch === ":") { for (const y of [0.55, 1.35]) s.line([at(u, v + y * size), at(u + 0.1, v + y * size)], color, w * 1.5); u += size * 0.6; continue; }
    if (ch !== " ") for (const k of DIGIT[ch]) { const [a, b, c, d] = SEG[k]; s.line([at(u + a * size, v + b * size), at(u + c * size, v + d * size)], color, w); }
    u += size * 1.6;
  }
  return s;
};
const front = (y) => (u, v) => [u, y, v];
/** Lying flat, read from the front edge. */
const top = (z, base) => (u, v) => [u, base - v, z];
const wheel = (s, x, y, r) => { for (let i = 0; i <= 12; i++) ring(s, "front", x, y + i, r, r, i < 12 ? "#1B232B" : "#2B333D"); ring(s, "front", x, y + 12.1, r, r * 0.62, "#F0A018"); return ring(s, "front", x, y + 12.2, r, r * 0.2, "#26303A"); };
const panel = (s, x, y, w, d, z) => {
  s.shadow(x, y, w, d, 8).box(x, y, z, w, d, 4, "#C3CBD3", "#17406A");
  for (let i = 1; i < 6; i++) s.line([[x + (w / 6) * i, y, z + 4.1], [x + (w / 6) * i, y + d, z + 4.1]], "#5F8DB8", 1);
  for (let i = 1; i < 4; i++) s.line([[x, y + (d / 4) * i, z + 4.1], [x + w, y + (d / 4) * i, z + 4.1]], "#5F8DB8", 1);
  return s;
};

const pictures = {
  "wifi-weather-station"() {
    const s = new Scene();
    s.shadow(-30, -30, 60, 60, 8).cyl(0, 0, 0, 30, 5, "#8794A0").cyl(0, 0, 5, 4.5, 62, "#AEB8C1");
    for (let i = 0; i < 6; i++) s.cyl(0, 0, 60 + i * 13, 17, 8, "#8794A0").cyl(0, 0, 67 + i * 13, 30, 5, "#E8EDF1", "#FFFFFF");
    s.cyl(0, 0, 145, 18, 5, "#E8EDF1", "#FFFFFF");
    s.shadow(62, 20, 104, 62, 8).box(62, 20, 0, 104, 62, 34, "#F2F5F8").poly([[70, 28, 34.1], [158, 28, 34.1], [158, 74, 34.1], [70, 74, 34.1]], "#132A3E");
    digits(s, top(34.2, 68), "28", 78, 2, 13, "#7FD1FF", 3); ring(s, "front", 78, 82.2, 17, 4, "#1769AA");
    for (let i = 0; i < 3; i++) s.line(Array.from({ length: 9 }, (_, k) => { const a = -0.8 + k * 0.2; return [134 + (6 + i * 7) * Math.sin(a), 64 - (6 + i * 7) * Math.cos(a), 34.2]; }), "#7FD1FF", 2.4);
    return s.line([[0, 6, 40], [18, 40, 1], [62, 50, 6]], "#4A5560", 2.6);
  },
  "automatic-plant-waterer"() {
    const s = new Scene();
    s.shadow(-36, -36, 72, 72, 10).cyl(0, 0, 0, 28, 44, "#C96F3F").cyl(0, 0, 44, 35, 13, "#D67C49").disc(0, 0, 57.2, 30, "#4B3527");
    const leaf = (x, y, z, dx, dy, dz, c) => s.poly([[0, 0, 57], [x * 0.5 - dy, y * 0.5 + dx, z * 0.6 + 40], [x, y, z + 57], [x * 0.5 + dy, y * 0.5 - dx, z * 0.6 + 30 + dz]], c);
    leaf(-52, -20, 62, 8, 10, 6, "#2E7D4F"); leaf(20, -54, 70, 10, 8, 4, "#3C9560"); leaf(-20, -30, 104, 12, 12, 2, "#2E7D4F"); leaf(46, 14, 66, 10, 14, 4, "#49A86E"); leaf(-12, 46, 58, 14, 6, 4, "#3C9560"); leaf(12, -4, 96, 14, 12, 0, "#49A86E");
    s.box(14, 16, 54, 5, 3, 24, "#1F7B55").line([[17, 18, 78], [44, 40, 86], [72, 50, 30], [84, 50, 26]], "#26303A", 2);
    s.shadow(80, 26, 104, 66, 8).box(80, 26, 0, 104, 66, 30, "#F2F5F8").poly([[88, 34, 30.1], [138, 34, 30.1], [138, 66, 30.1], [88, 66, 30.1]], "#132A3E");
    digits(s, top(30.2, 60), "42", 94, 0, 9, "#7FE0A8", 2.6); s.cyl(160, 52, 30, 11, 8, "#26303A", "#46525E").line([[160, 52, 38.2], [160, 43, 38.2]], "#fff", 2.4).led(94, 78, 30, "#3CA66B");
    return s.line([[80, 72, 12], [50, 74, 6], [26, 56, 30], [16, 26, 76], [8, 12, 62]], "#7FC4E8", 4.5);
  },
  "lora-field-sensor"() {
    const s = new Scene();
    panel(s, -40, -20, 92, 116, 0);
    s.shadow(72, 0, 118, 92, 8).box(72, 0, 0, 118, 92, 12, "#DCE2E7", "#C6CED6");
    s.box(82, 10, 12, 64, 54, 3, "#1B4A6B").chip(90, 22, 15, 20, 20, 4).box(118, 16, 15, 20, 20, 5, "#C6CED6", "#DCE2E7").smd(92, 50, 15).smd(104, 50, 15, "#4A5560").led(120, 48, 15, "#3CA66B").box(136, 48, 15, 6, 6, 4, "#C3CBD3");
    s.cyl(168, 20, 12, 7, 8, "#E2B65A").cyl(168, 20, 20, 5, 96, "#26303A", "#46525E");
    for (let i = 0; i < 24; i++) ring(s, "side", 84 + i * 3.6, 78, 21, 9, i > 21 ? "#C3CBD3" : i > 17 ? "#26303A" : "#3C9560");
    s.line([[52, 60, 3], [64, 66, 1], [72, 62, 5]], "#26303A", 3);
    for (let i = 1; i < 4; i++) for (const sign of [-1, 1]) s.line(Array.from({ length: 9 }, (_, k) => { const a = -0.7 + k * 0.175, r = 10 + i * 9; return [168 + sign * r * Math.cos(a) * 0.72, 20 - sign * r * Math.cos(a) * 0.72, 118 + r * Math.sin(a)]; }), "#1769AA", 2.4);
    return s;
  },
  "solar-battery-monitor"() {
    const s = new Scene();
    s.shadow(-10, -10, 112, 66, 9).box(-10, -10, 0, 112, 66, 66, "#2B4A66").box(-10, -10, 66, 112, 66, 9, "#1D3348", "#294661");
    s.cyl(8, 10, 75, 7, 8, "#D94343", "#E87272").cyl(84, 10, 75, 7, 8, "#26303A", "#5E6975");
    s.poly([[4, 56.1, 14], [88, 56.1, 14], [88, 56.1, 50], [4, 56.1, 50]], "#F2C04E"); digits(s, front(56.3), "12", 24, 22, 10, "#1D3348", 4); s.line([[62, 56.3, 42], [68, 56.3, 24], [74, 56.3, 42]], "#1D3348", 4);
    s.shadow(110, 24, 96, 74, 8).box(110, 24, 0, 96, 74, 28, "#F2F5F8").poly([[118, 32, 28.1], [198, 32, 28.1], [198, 76, 28.1], [118, 76, 28.1]], "#132A3E");
    digits(s, top(28.2, 70), "128", 124, 2, 10, "#FFD36B", 2.8); s.line([[176, 66, 28.2], [181, 54, 28.2], [186, 60, 28.2], [192, 40, 28.2]], "#7FE0A8", 2.6);
    for (const [u, c] of [[126, "#D94343"], [140, "#26303A"], [176, "#D94343"], [190, "#26303A"]]) ring(s, "front", u, 98.2, 13, 4, c);
    return s.line([[8, 10, 83], [20, 60, 96], [80, 104, 30], [126, 100, 13]], "#D94343", 3.6).line([[84, 10, 83], [96, 62, 78], [116, 112, 20], [140, 100, 13]], "#26303A", 3.6);
  },
  "line-following-robot"() {
    const s = new Scene();
    s.poly([[-60, 30, 0], [250, 30, 0], [250, 46, 0], [-60, 46, 0]], "#26303A"); s.shadow(0, -14, 160, 108, 10);
    wheel(s, 34, -16, 25); s.box(-6, 0, 20, 172, 76, 7, "#F0A018", "#F6B23E").box(150, 8, 6, 14, 60, 12, "#1F7B55");
    for (let i = 0; i < 5; i++) s.box(164, 13 + i * 11, 7, 3, 7, 8, "#11181F");
    parts.uno(s, 12, -14); return wheel(s, 34, 78, 25);
  },
  "desk-clock-thermometer"() {
    const s = new Scene();
    s.shadow(0, 0, 190, 56, 9).box(0, 0, 0, 190, 56, 78, "#C98F55", "#DBA76F").poly([[9, 56.1, 9], [181, 56.1, 9], [181, 56.1, 69], [9, 56.1, 69]], "#11181F");
    digits(s, front(56.3), "10:24", 22, 20, 18, "#FF9F3F", 5.4);
    s.cyl(150, 26, 78, 9, 5, "#26303A", "#46525E").cyl(120, 26, 78, 9, 5, "#26303A", "#46525E");
    return s.line([[190, 20, 8], [214, 22, 2], [232, 48, 1], [224, 84, 1]], "#26303A", 4);
  },
  "motorised-camera-slider"() {
    const s = new Scene();
    s.shadow(-6, 4, 262, 70, 9);
    for (const x of [0, 236]) s.box(x, 0, 0, 14, 74, 26, "#2B333D");
    s.cyl(-22, 37, 0, 20, 34, "#2B333D", "#AEB8C1").cyl(-22, 37, 34, 5, 12, "#C3CBD3", "#EEF1F4");
    for (const y of [16, 54]) s.box(14, y, 14, 222, 6, 6, "#AEB8C1", "#EEF1F4");
    s.line([[-22, 37, 42], [236, 37, 24]], "#11181F", 2.4);
    s.box(92, 6, 20, 66, 62, 10, "#F0A018", "#F6B23E").cyl(125, 37, 30, 9, 16, "#46525E").box(84, 22, 46, 82, 32, 50, "#26303A", "#36414C").box(108, 28, 96, 30, 18, 9, "#26303A", "#36414C");
    for (let i = 0; i <= 22; i++) ring(s, "front", 124, 54 + i, 70, 19, i % 7 < 2 ? "#5E6975" : "#1B232B");
    ring(s, "front", 124, 76.2, 70, 15, "#0B1A26"); ring(s, "front", 124, 76.3, 70, 10, "#1D5E94"); ring(s, "front", 119, 76.4, 75, 3.4, "#BFE0F5");
    return s.cyl(150, 32, 96, 5, 5, "#D94343", "#E87272");
  },
  "room-dashboard"() {
    const s = parts.monitor(new Scene());
    s.poly([[4, 35.4, 42], [176, 35.4, 42], [176, 35.4, 134], [4, 35.4, 134]], "#12283B"); digits(s, front(35.5), "10:24", 16, 92, 15, "#FFFFFF", 4.6); digits(s, front(35.5), "27", 124, 98, 11, "#FFD36B", 3.6);
    for (let i = 0; i < 3; i++) { const u = 14 + i * 53; s.poly([[u, 35.5, 50], [u + 46, 35.5, 50], [u + 46, 35.5, 82], [u, 35.5, 82]], "#1D4260").line([[u + 7, 35.6, 74], [u + 26, 35.6, 74]], "#8FB6D3", 2.6); s.line([0, 1, 2, 3, 4].map((k) => [u + 7 + k * 8, 35.6, 57 + [0, 6, 3, 9, 6 - i * 2][k]]), ["#7FE0A8", "#7FD1FF", "#FFD36B"][i], 2.6); }
    return inFront(s, parts.sbc(new Scene()), 0.5, 0.56, 0.62);
  },
  "pocket-altimeter"() {
    const s = new Scene();
    s.shadow(0, 0, 150, 84, 9).box(0, 0, 0, 150, 84, 26, "#F0A018", "#F6B23E").poly([[10, 10, 26.1], [106, 10, 26.1], [106, 74, 26.1], [10, 74, 26.1]], "#26303A").poly([[15, 15, 26.2], [101, 15, 26.2], [101, 69, 26.2], [15, 69, 26.2]], "#CFE2D2");
    digits(s, top(26.3, 64), "920", 22, 14, 13, "#1B3A2B", 4.2); s.line([[22, 60, 26.3], [40, 56, 26.3], [52, 60, 26.3], [66, 50, 26.3], [80, 58, 26.3], [94, 54, 26.3]], "#1B3A2B", 2.2);
    s.cyl(128, 26, 26, 11, 6, "#26303A", "#46525E").cyl(128, 58, 26, 11, 6, "#D94343", "#E87272");
    ring(s, "side", 150.1, 42, 13, 7, "#26303A"); return s.line([[150, 42, 13], [176, 34, 6], [198, 52, 1], [184, 82, 1], [160, 78, 8], [150, 42, 13]], "#1769AA", 4);
  },
};
/** Places a second drawing in front of the first, at its own size. */
function inFront(one, two, dx, dy, scale) {
  const s = new Scene(), w = one.b[2] - one.b[0], h = one.b[3] - one.b[1], x = one.b[0] + w * dx - two.b[0] * scale, y = one.b[1] + h * dy - two.b[1] * scale;
  s.out.push(`<g>${one.out.join("")}</g>`, `<g transform="translate(${x} ${y}) scale(${scale})">${two.out.join("")}</g>`);
  s.b = [one.b[0], one.b[1], Math.max(one.b[2], x + two.b[2] * scale), Math.max(one.b[3], y + two.b[3] * scale)];
  return s;
}

const out = join(root, "db/seed/projects");
mkdirSync(out, { recursive: true });
for (const [name, draw] of Object.entries(pictures)) {
  const art = await sharp(Buffer.from(draw().svg(4, false)), { density: 260 }).resize(900, 620, { fit: "inside" }).png().toBuffer();
  await sharp({ create: { width: 1200, height: 900, channels: 3, background: "#EDF2FA" } }).composite([{ input: art }]).webp({ quality: 86 }).toFile(join(out, `${name}.webp`));
}
console.log(`drew ${Object.keys(pictures).length} project pictures`);
