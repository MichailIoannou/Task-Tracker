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

const concepts = [
	{
		id: '1-check-clock',
		name: 'Check clock',
		blurb: 'A clock whose hands form a tick: time tracked, task done. Frost ring, green "Done" tick.',
		body: `
  <circle cx="512" cy="512" r="300" fill="${n[1]}" stroke="${n[8]}" stroke-width="64"/>
  ${[0, 90, 180, 270].map((a) => `<rect x="500" y="250" width="24" height="56" rx="12" fill="${n[4]}" transform="rotate(${a} 512 512)"/>`).join('')}
  <polyline points="372,520 474,622 666,404" fill="none" stroke="${n[14]}" stroke-width="76" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="474" cy="622" r="22" fill="${n[6]}"/>`
	},
	{
		id: '2-day-timeline',
		name: 'Day timeline',
		blurb: "The Daily view in miniature: tag-coloured blocks in rows with a red 'now' line.",
		body: (() => {
			const rows = [
				[300, [[208, 548, 10], [564, 768, 14]]],
				[460, [[268, 476, 13], [492, 816, 15]]],
				[620, [[208, 412, 12], [428, 660, 8]]]
			];
			const blocks = rows
				.map(([y, segs]) => segs.map(([a, b, c]) => `<rect x="${a}" y="${y}" width="${b - a}" height="112" rx="30" fill="${n[c]}"/>`).join(''))
				.join('\n  ');
			return `
  ${blocks}
  <rect x="694" y="250" width="20" height="530" rx="10" fill="${n[11]}"/>
  <circle cx="704" cy="246" r="34" fill="${n[11]}"/>`;
		})()
	},
	{
		id: '3-stopwatch-dot',
		name: 'Stopwatch',
		blurb: "A stopwatch with a frost progress arc and the green 'tracking' dot in the middle.",
		body: `
  <rect x="452" y="170" width="120" height="74" rx="24" fill="${n[4]}"/>
  <rect x="488" y="226" width="48" height="70" fill="${n[4]}"/>
  <rect x="738" y="268" width="84" height="56" rx="20" fill="${n[4]}" transform="rotate(45 780 296)"/>
  <circle cx="512" cy="572" r="286" fill="${n[1]}" stroke="${n[4]}" stroke-width="52"/>
  <circle cx="512" cy="572" r="196" fill="none" stroke="${n[3]}" stroke-width="52"/>
  ${arc(512, 572, 196, 0, 250, n[8], 52)}
  <circle cx="512" cy="572" r="104" fill="${n[14]}" fill-opacity=".25"/>
  <circle cx="512" cy="572" r="66" fill="${n[14]}"/>`
	},
	{
		id: '4-tag-ring',
		name: 'Tag ring',
		blurb: 'A day as a clock dial split into tag colours, with a grey untracked gap and a hand at "now".',
		body: `
  <circle cx="512" cy="512" r="290" fill="none" stroke="${n[3]}" stroke-width="120"/>
  ${arc(512, 512, 290, 0, 115, n[10], 120, 22)}
  ${arc(512, 512, 290, 115, 200, n[14], 120, 22)}
  ${arc(512, 512, 290, 200, 245, n[13], 120, 22)}
  ${arc(512, 512, 290, 245, 300, n[15], 120, 22)}
  <line x1="512" y1="512" x2="${512 + 200 * Math.sin((300 * Math.PI) / 180)}" y2="${512 - 200 * Math.cos((300 * Math.PI) / 180)}" stroke="${n[6]}" stroke-width="44" stroke-linecap="round"/>
  <circle cx="512" cy="512" r="46" fill="${n[6]}"/>`
	},
	{
		id: '5-t-monogram',
		name: 'T monogram',
		blurb: 'A bold "T" for Task Tracker whose crossbar is a timeline of tag colours.',
		body: `
  <defs><clipPath id="bar"><rect x="212" y="236" width="600" height="160" rx="48"/></clipPath></defs>
  <g clip-path="url(#bar)">
    <rect x="212" y="236" width="190" height="160" fill="${n[10]}"/>
    <rect x="414" y="236" width="196" height="160" fill="${n[14]}"/>
    <rect x="622" y="236" width="100" height="160" fill="${n[13]}"/>
    <rect x="734" y="236" width="78" height="160" fill="${n[15]}"/>
  </g>
  <path d="M432 412 H592 V748 a80 80 0 0 1 -160 0 Z" fill="${n[6]}"/>`
	}
];

for (const c of concepts) fs.writeFileSync(path.join(OUT, `${c.id}.svg`), svg(c.id, c.body));

// Combined sheet SVG (for figcraft import): five icons in a row with labels.
const sheet = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2900 760" width="2900" height="760">
<rect width="2900" height="760" fill="${n[0]}"/>
${concepts
	.map((c, i) => {
		const inner = svg(c.id, c.body).replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
		const x = 60 + i * 570;
		return `<g transform="translate(${x} 60) scale(0.5)">${inner}</g>
<text x="${x + 256}" y="640" fill="${n[6]}" font-family="Inter, Segoe UI, sans-serif" font-size="40" font-weight="600" text-anchor="middle">${i + 1}. ${c.name}</text>`;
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
<h1>Task Tracker app icon concepts</h1><p class="sub">Nord palette from the app. Sizes 256, 128, 64, 32 and 16 px, on the dark and light themes.</p>
<div class="row" style="border:0;padding:0"><div></div><div class="hdr">Dark</div><div class="hdr">Light</div></div>
${concepts
	.map((c, i) => {
		const src = fs.readFileSync(path.join(OUT, `${c.id}.svg`), 'utf8');
		const uri = 'data:image/svg+xml;base64,' + Buffer.from(src).toString('base64');
		const imgs = sizes.map((s) => `<img src="${uri}" width="${s}" height="${s}">`).join('');
		return `<div class="row"><div><div class="name">${i + 1}. ${c.name}</div><div class="blurb">${c.blurb}</div></div>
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
