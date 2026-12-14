import { stateAt, TOTAL, FPS } from "../app/out/story.mjs";
import fs from "node:fs";
const rows = [];
for (let f = 0; f < TOTAL; f++) { const s = stateAt(f / FPS); rows.push([s.k, s.env, s.rovs.reduce((a, r) => a + Math.abs(r.th[0]) + Math.abs(r.th[1]) + Math.abs(r.th[2]), 0)]); }
fs.writeFileSync(new URL("./thrust.json", import.meta.url), JSON.stringify(rows));
console.log(rows.length);
