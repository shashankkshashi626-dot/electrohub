// Draws the original isometric component illustrations in public/parts.
// They show generic package styles. They carry no manufacturer logos and are labelled as illustrations.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { root } from "./lib.mjs";
import { pair, parts, Scene } from "./scene.mjs";

const files = { devkit: parts.devkit(), uno: parts.uno(), sbc: parts.sbc(), lga: parts.lga(), qfn: parts.qfn(), vssop: parts.vssop(), lqfp: parts.lqfp(), htssop: parts.htssop(), sot223: parts.sot223(), sot23: parts.sot23() };
for (const name of ["htssop16", "soic", "qfn56", "son", "to263", "module", "pico", "nano"]) files[name] = parts[name]();
const computer = ["cpu", "motherboard", "ram", "graphics-card", "m2-ssd", "hard-drive", "psu", "pc-case", "cpu-cooler", "case-fan", "monitor", "keyboard", "mouse", "webcam", "headset"];
for (const name of computer) files[name] = parts[name]();
files["cat-computer-components"] = pair("motherboard", "graphics-card", 0.62, 0.3);
files["cat-computer-accessories"] = pair("monitor", "keyboard", -0.28, 0.52);
files["cat-development-boards"] = parts.uno();
files["cat-sensors-modules"] = parts.lga();
files["cat-communication-modules"] = parts.antenna();
files["cat-ics-semiconductors"] = parts.vssop();
files["cat-processors-gpus"] = parts.lqfp();
files["cat-robotics-automation"] = parts.motor();
files["cat-power-electronics"] = parts.sot223();
files["cat-test-measurement"] = parts.meter();
for (const [name, scene] of Object.entries(files)) writeFileSync(join(root, "public/parts", `${name}.svg`), scene.svg());
// The other categories have photos. These two use their drawing until a photo is added.
for (const name of ["cat-computer-components", "cat-computer-accessories"]) await sharp(Buffer.from(files[name].svg(10, false)), { density: 220 }).resize(900, 600, { fit: "contain", background: "#0000" }).webp({ quality: 86 }).toFile(join(root, "public/parts", `${name}.webp`));

// Hero: a bench layout, drawn back to front
const hero = new Scene();
for (let i = -40; i <= 440; i += 40) hero.line([[i, -60], [i, 330]], "rgb(110 135 160 / .3)", 1).line([[-40, i * 0.8 - 28], [440, i * 0.8 - 28]], "rgb(110 135 160 / .3)", 1);
parts.motor(hero, 0, -30);
parts.sbc(hero, 130, -40);
parts.lga(hero, 326, -30);
parts.uno(hero, 20, 90);
parts.qfn(hero, 200, 102);
parts.meter(hero, 320, 90);
parts.devkit(hero, 60, 232);
parts.sot223(hero, 226, 246);
writeFileSync(join(root, "public/parts/hero.svg"), hero.svg(0, false));
console.log(`drew ${Object.keys(files).length + 1} illustrations`);
