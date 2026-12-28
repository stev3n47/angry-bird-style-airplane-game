// One-off: turns Natural Earth's 1:110m coastlines (public domain, via the world-atlas package) into the small
// land mask the map screen is painted from. Usage: node tools/make-land.mjs path/to/land-110m.json
import { readFileSync, writeFileSync } from 'node:fs';
const T = JSON.parse(readFileSync(process.argv[2])), { scale: [kx, ky], translate: [tx, ty] } = T.transform;
const arcs = T.arcs.map((a) => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * kx + tx, y * ky + ty]; }); });
const arc = (i) => (i >= 0 ? arcs[i] : [...arcs[~i]].reverse());
const ring = (r) => r.flatMap((i, k) => (k ? arc(i).slice(1) : arc(i)));
// a coast that crosses the date line jumps from 180 to -180; walk it so it stays in one piece
const unwrap = (r) => { let o = 0; return r.map(([x, y], i) => { if (i) { const d = x - r[i - 1][0]; if (d > 180) o -= 360; else if (d < -180) o += 360; } return [x + o, y]; }); };
const polys = T.objects.land.geometries.flatMap((g) => (g.type === 'Polygon' ? [g.arcs] : g.arcs)).map((p) => p.map(ring).map(unwrap));
export const W = 720, H = 324, N = 82, S = -58;
const bits = new Uint8Array(W * H);
for (let y = 0; y < H; y++) { const lat = N - ((y + 0.5) / H) * (N - S); for (const p of polys) { const xs = []; for (const r of p) for (let i = 0; i < r.length - 1; i++) { const [x0, y0] = r[i], [x1, y1] = r[i + 1]; if (y0 > lat !== y1 > lat) xs.push(((x1 - x0) * (lat - y0)) / (y1 - y0) + x0); } xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.ceil(((xs[i] + 180) / 360) * W - 0.5); ((x + 0.5) / W) * 360 - 180 < xs[i + 1]; x++) bits[y * W + (((x % W) + W) % W)] = 1; } }
// run lengths, base 36, rows joined: small and readable enough
const rows = []; for (let y = 0; y < H; y++) { const r = []; let v = 0, n = 0; for (let x = 0; x < W; x++) { if (bits[y * W + x] === v) n++; else { r.push(n.toString(36)); v ^= 1; n = 1; } } r.push(n.toString(36)); rows.push(r.join(' ')); }
writeFileSync(new URL('../src/data/land.js', import.meta.url), `// Land mask, ${W} x ${H}, latitude ${N} to ${S}. Made by tools/make-land.mjs from Natural Earth (public domain).\nexport const LAND = { w: ${W}, h: ${H}, north: ${N}, south: ${S}, rows: \`\n${rows.join('\n')}\n\`.trim().split('\\n') };\n`);
