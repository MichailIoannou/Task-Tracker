// Generates 5 app-icon concepts (SVG), PNG previews and a comparison sheet.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire('C:/Users/michaili/Personal/Task-Tracker/package.json');
const { chromium } = require('playwright');

const OUT = process.argv[2];
fs.mkdirSync(path.join(OUT, 'png'), { recursive: true });

const n = {
	0: '#2e3440', 1: '#3b4252', 2: '#434c5e', 3: '#4c566a', 4: '#d8dee9', 5: '#e5e9f0', 6: '#eceff4',
	7: '#8fbcbb', 8: '#88c0d0', 9: '#81a1c1', 10: '#5e81ac', 11: '#bf616a', 12: '#d08770', 13: '#ebcb8b',
	14: '#a3be8c', 15: '#b48ead'
};

const tile = (id) => `
  <defs><linearGradient id="bg-${id}" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${n[2]}"/><stop offset="1" stop-color="${n[0]}"/>
  </linearGradient></defs>
  <rect x="32" y="32" width="960" height="960" rx="216" fill="url(#bg-${id})"/>
  <rect x="33" y="33" width="958" height="958" rx="215" fill="none" stroke="${n[3]}" stroke-opacity=".6" stroke-width="2"/>`;

const svg = (id, body) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">${tile(id)}${body}\n</svg>\n`;

// Arc on a circle by dasharray: from/to in degrees clockwise from 12 o'clock.
const arc = (cx, cy, r, from, to, color, width, gap = 0) => {
	const C = 2 * Math.PI * r;
	const len = ((to - from) / 360) * C - gap;
	const off = -((from / 360) * C + gap / 2);
	return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="${width}"
    stroke-dasharray="${len.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"/>`;
};

const tile2 = (id, light) => light ? `
  <defs><linearGradient id="bg-${id}" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="${n[5]}"/>
  </linearGradient></defs>
  <rect x="32" y="32" width="960" height="960" rx="216" fill="url(#bg-${id})"/>
  <rect x="33" y="33" width="958" height="958" rx="215" fill="none" stroke="${n[4]}" stroke-width="2"/>` : tile(id);
const svg2 = (id, body, light) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">${tile2(id, light)}${body}\n</svg>\n`;

const CX = 512, CY = 572;
const crown = (c, cy = CY, r = 286) => {
	const top = cy - r - 116;
	return `
  <rect x="452" y="${top}" width="120" height="74" rx="24" fill="${c}"/>
  <rect x="488" y="${top + 56}" width="48" height="70" fill="${c}"/>
  <rect x="738" y="${cy - 304}" width="84" height="56" rx="20" fill="${c}" transform="rotate(45 780 ${cy - 276})"/>`;
};
const tags = (r, w, segs, gap = 18) => segs.map(([a, b, c]) => arc(CX, CY, r, a, b, n[c], w, gap)).join('\n  ');
const FOUR = [[0, 110, 10], [110, 190, 14], [190, 240, 13], [240, 290, 15]];
const hand = (deg, len, c, w = 40) =>
	`<line x1="${CX}" y1="${CY}" x2="${(CX + len * Math.sin((deg * Math.PI) / 180)).toFixed(1)}" y2="${(CY - len * Math.cos((deg * Math.PI) / 180)).toFixed(1)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
const dot = (x, y, r, c = n[14]) => `<circle cx="${x}" cy="${y}" r="${r * 1.6}" fill="${c}" fill-opacity=".25"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const at = (deg, r) => [CX + r * Math.sin((deg * Math.PI) / 180), CY - r * Math.cos((deg * Math.PI) / 180)];

const concepts = [
	{
		id: 'A-tag-dial-dot',
		name: 'Tag dial + dot',
		blurb: "Stopwatch frame; the inner dial is split into tag colours, with the green tracking dot in the middle.",
		body: `${crown(n[4])}
  <circle cx="${CX}" cy="${CY}" r="286" fill="${n[1]}" stroke="${n[4]}" stroke-width="52"/>
  <circle cx="${CX}" cy="${CY}" r="196" fill="none" stroke="${n[3]}" stroke-width="56"/>
  ${tags(196, 56, FOUR)}
  ${dot(CX, CY, 66)}`
	},
	{
		id: 'B-tag-dial-hand',
		name: 'Tag dial + hand',
		blurb: 'Same frame and tag dial, but a white hand points at the end of tracked time instead of a dot.',
		body: `${crown(n[4])}
  <circle cx="${CX}" cy="${CY}" r="286" fill="${n[1]}" stroke="${n[4]}" stroke-width="52"/>
  <circle cx="${CX}" cy="${CY}" r="196" fill="none" stroke="${n[3]}" stroke-width="56"/>
  ${tags(196, 56, FOUR)}
  ${hand(290, 132, n[6], 38)}
  <circle cx="${CX}" cy="${CY}" r="38" fill="${n[6]}"/>`
	},
	{
		id: 'C-ring-body-hand',
		name: 'Ring body + hand',
		blurb: 'No white frame: the tag ring itself is the stopwatch body, with crown and button on top.',
		body: `${crown(n[4], CY, 270)}
  <circle cx="${CX}" cy="${CY}" r="270" fill="${n[1]}" stroke="${n[3]}" stroke-width="112"/>
  ${tags(270, 112, FOUR, 22)}
  ${hand(290, 140, n[6], 42)}
  <circle cx="${CX}" cy="${CY}" r="42" fill="${n[6]}"/>`
	},
	{
		id: 'D-ring-body-dot',
		name: 'Ring body + dot',
		blurb: 'Bolder ring body with three tag colours and a big tracking dot. Built to stay clear at 16 px.',
		body: `${crown(n[4], CY, 270)}
  <circle cx="${CX}" cy="${CY}" r="270" fill="${n[1]}" stroke="${n[3]}" stroke-width="132"/>
  ${tags(270, 132, [[0, 140, 10], [140, 230, 14], [230, 295, 13]], 24)}
  ${dot(CX, CY, 84)}`
	},
	{
		id: 'E-live-sweep',
		name: 'Live sweep',
		blurb: 'Stopwatch frame with tag colours sweeping round; the tracking dot rides the tip, like a timer running now.',
		body: (() => {
			const [x, y] = at(250, 196);
			return `${crown(n[4])}
  <circle cx="${CX}" cy="${CY}" r="286" fill="${n[1]}" stroke="${n[4]}" stroke-width="52"/>
  ${tags(196, 56, [[0, 100, 10], [100, 180, 14], [180, 250, 13]], 0)}
  ${dot(x.toFixed(1), y.toFixed(1), 50)}
  <circle cx="${CX}" cy="${CY}" r="30" fill="${n[4]}"/>`;
		})()
	},
	{
		id: 'F-light-tile',
		name: 'Light tile',
		blurb: "Option A on a light tile with a dark frame, matching the app's light theme.",
		light: true,
		body: `${crown(n[0])}
  <circle cx="${CX}" cy="${CY}" r="286" fill="#ffffff" stroke="${n[0]}" stroke-width="52"/>
  <circle cx="${CX}" cy="${CY}" r="196" fill="none" stroke="${n[4]}" stroke-width="56"/>
  ${tags(196, 56, FOUR)}
  ${dot(CX, CY, 66)}`
	}
];
for (const c of concepts) fs.writeFileSync(path.join(OUT, `${c.id}.svg`), svg2(c.id, c.body, c.light));

// Combined sheet SVG (for figcraft import): five icons in a row with labels.
const sheet = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3470 760" width="3470" height="760">
<rect width="3470" height="760" fill="${n[0]}"/>
${concepts
	.map((c, i) => {
		const inner = svg2(c.id, c.body, c.light).replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
		const x = 60 + i * 570;
		return `<g transform="translate(${x} 60) scale(0.5)">${inner}</g>
<text x="${x + 256}" y="640" fill="${n[6]}" font-family="Inter, Segoe UI, sans-serif" font-size="40" font-weight="600" text-anchor="middle">${c.id[0]}. ${c.name}</text>`;
	})
	.join('\n')}
</svg>\n`;
fs.writeFileSync(path.join(OUT, 'all-concepts.svg'), sheet);

// Comparison HTML: each concept at several sizes on dark and light backgrounds.
const sizes = [256, 128, 64, 32, 16];
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;font-family:'Inter','Segoe UI',sans-serif;background:${n[0]};color:${n[6]};padding:40px 48px}
h1{font-size:30px;margin:0 0 6px} p.sub{color:${n[4]};margin:0 0 28px;font-size:16px}
.row{display:grid;grid-template-columns:300px 1fr 1fr;gap:24px;align-items:center;padding:20px 0;border-top:1px solid ${n[2]}}
.name{font-size:22px;font-weight:600}.blurb{color:${n[4]};font-size:15px;margin-top:6px;line-height:1.4}
.strip{display:flex;gap:22px;align-items:flex-end;padding:18px;border-radius:14px}
.dark{background:${n[1]}}.light{background:${n[6]}}
.hdr{color:${n[4]};font-size:14px;padding-bottom:4px}
</style></head><body>
<h1>App icon round 2: Stopwatch × Tag ring</h1><p class="sub">Nord palette from the app. Sizes 256, 128, 64, 32 and 16 px, on the dark and light themes.</p>
<div class="row" style="border:0;padding:0"><div></div><div class="hdr">Dark</div><div class="hdr">Light</div></div>
${concepts
	.map((c, i) => {
		const src = fs.readFileSync(path.join(OUT, `${c.id}.svg`), 'utf8');
		const uri = 'data:image/svg+xml;base64,' + Buffer.from(src).toString('base64');
		const imgs = sizes.map((s) => `<img src="${uri}" width="${s}" height="${s}">`).join('');
		return `<div class="row"><div><div class="name">${c.id[0]}. ${c.name}</div><div class="blurb">${c.blurb}</div></div>
<div class="strip dark">${imgs}</div><div class="strip light">${imgs}</div></div>`;
	})
	.join('\n')}
</body></html>`;
fs.writeFileSync(path.join(OUT, 'comparison.html'), html);

let browser;
try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ channel: 'msedge' }); }
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
for (const c of concepts) {
	const src = fs.readFileSync(path.join(OUT, `${c.id}.svg`), 'utf8');
	for (const s of [1024, 512, 256]) {
		await page.setViewportSize({ width: s, height: s });
		await page.setContent(`<html><body style="margin:0;background:transparent">${src.replace('width="1024" height="1024"', `width="${s}" height="${s}"`)}</body></html>`);
		await page.screenshot({ path: path.join(OUT, 'png', `${c.id}-${s}.png`), omitBackground: true });
	}
}
const p2 = await browser.newPage({ viewport: { width: 1760, height: 900 }, deviceScaleFactor: 2 });
await p2.setContent(html);
await p2.screenshot({ path: path.join(OUT, 'comparison.png'), fullPage: true });
await browser.close();
console.log('done');
