// Round 3: iterations of round-2 design B (stopwatch + tag dial + hand), tuned for small sizes.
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
const rad = (d) => (d * Math.PI) / 180;
const pt = (cx, cy, r, d) => [cx + r * Math.sin(rad(d)), cy - r * Math.cos(rad(d))];

const tile = (id) => `
  <defs><linearGradient id="bg-${id}" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="${n[2]}"/><stop offset="1" stop-color="${n[0]}"/>
  </linearGradient></defs>
  <rect x="32" y="32" width="960" height="960" rx="216" fill="url(#bg-${id})"/>
  <rect x="33" y="33" width="958" height="958" rx="215" fill="none" stroke="${n[3]}" stroke-opacity=".6" stroke-width="2"/>`;
const svg = (id, body, noTile) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">${noTile ? '' : tile(id)}${body}\n</svg>\n`;

const arc = (cx, cy, r, from, to, color, width, gap = 0) => {
	const C = 2 * Math.PI * r;
	const len = ((to - from) / 360) * C - gap;
	const off = -((from / 360) * C + gap / 2);
	return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="${width}"
    stroke-dasharray="${len.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"/>`;
};
const wedge = (cx, cy, r, a, b, color) => {
	const [x1, y1] = pt(cx, cy, r, a), [x2, y2] = pt(cx, cy, r, b);
	return `<path d="M${cx} ${cy} L${x1.toFixed(1)} ${y1.toFixed(1)} A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z" fill="${color}"/>`;
};

// One stopwatch, parameterised.
function watch(o) {
	const { cx = 512, cy = 580, r = 300, frame = 64, frameColor = n[4], dialR = 200, dialW = 84, segs, gap = 20,
		hand = 290, handLen = 150, handW = 52, hub = 48, button = true, crownW = 140, crownH = 80, pie = false, track = n[3] } = o;
	const outer = r + frame / 2;
	const top = cy - outer - crownH - 30;
	let s = `
  <rect x="${cx - crownW / 2}" y="${top}" width="${crownW}" height="${crownH}" rx="${crownH * 0.3}" fill="${frameColor}"/>
  <rect x="${cx - 28}" y="${top + crownH - 10}" width="56" height="${42}" fill="${frameColor}"/>`;
	if (button) {
		const [bx, by] = pt(cx, cy, outer + 26, 45);
		s += `\n  <rect x="${(bx - 46).toFixed(1)}" y="${(by - 30).toFixed(1)}" width="92" height="60" rx="20" fill="${frameColor}" transform="rotate(45 ${bx.toFixed(1)} ${by.toFixed(1)})"/>`;
	}
	s += `\n  <circle cx="${cx}" cy="${cy}" r="${r}" fill="${n[1]}" stroke="${frameColor}" stroke-width="${frame}"/>`;
	if (pie) {
		s += `\n  ${wedge(cx, cy, dialR, 0, 359.99, track).replace(/ Z"/, ' Z"')}`;
		s += `\n  <circle cx="${cx}" cy="${cy}" r="${dialR}" fill="${track}"/>`;
		s += segs.map(([a, b, c]) => `\n  ${wedge(cx, cy, dialR, a, b, n[c])}`).join('');
		s += [0, ...segs.map((x) => x[1])].map((d) => { const [x, y] = pt(cx, cy, dialR + 2, d); return `\n  <line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${n[1]}" stroke-width="${gap}"/>`; }).join('');
	} else {
		s += `\n  <circle cx="${cx}" cy="${cy}" r="${dialR}" fill="none" stroke="${track}" stroke-width="${dialW}"/>`;
		s += segs.map(([a, b, c]) => `\n  ${arc(cx, cy, dialR, a, b, n[c], dialW, gap)}`).join('');
	}
	const [hx, hy] = pt(cx, cy, handLen, hand);
	if (pie) s += `\n  <line x1="${cx}" y1="${cy}" x2="${hx.toFixed(1)}" y2="${hy.toFixed(1)}" stroke="${n[1]}" stroke-width="${handW + 24}" stroke-linecap="round"/>`;
	s += `\n  <line x1="${cx}" y1="${cy}" x2="${hx.toFixed(1)}" y2="${hy.toFixed(1)}" stroke="${n[6]}" stroke-width="${handW}" stroke-linecap="round"/>`;
	if (pie) s += `\n  <circle cx="${cx}" cy="${cy}" r="${hub + 12}" fill="${n[1]}"/>`;
	s += `\n  <circle cx="${cx}" cy="${cy}" r="${hub}" fill="${n[6]}"/>`;
	return s;
}

const THREE = [[0, 130, 10], [130, 220, 14], [220, 290, 13]];
const concepts = [
	{
		id: 'B0-original', name: 'B as it was', blurb: 'Round 2 design B, for comparison.',
		body: watch({ cy: 572, r: 286, frame: 52, dialR: 196, dialW: 56, gap: 18, handLen: 132, handW: 38, hub: 38, crownW: 120, crownH: 74,
			segs: [[0, 110, 10], [110, 190, 14], [190, 240, 13], [240, 290, 15]] })
	},
	{
		id: 'B1-bolder', name: 'Bolder', blurb: 'Thicker frame, dial and hand; three tag colours instead of four.',
		body: watch({ segs: THREE })
	},
	{
		id: 'B2-no-button', name: 'Bolder, no side button', blurb: 'As B1 without the side button, so the outline is simpler and the crown reads clearly.',
		body: watch({ segs: THREE, button: false, crownW: 170, crownH: 88 })
	},
	{
		id: 'B3-pie-dial', name: 'Pie dial', blurb: 'The dial is filled wedges rather than a thin ring, so the colours stay big at 16 px.',
		body: watch({ segs: THREE, pie: true, dialR: 226, gap: 18, handLen: 168, handW: 48, hub: 44, button: false, crownW: 170, crownH: 88 })
	},
	{
		id: 'B4-max-size', name: 'Fills the tile', blurb: 'B2 scaled up to fill the tile, with a heavier ring and hand.',
		body: watch({ cy: 596, r: 330, frame: 76, dialR: 220, dialW: 108, gap: 24, handLen: 160, handW: 64, hub: 58, button: false, crownW: 190, crownH: 92, segs: THREE })
	},
	{
		id: 'B5-two-tags', name: 'Two tags, max size', blurb: 'B4 cut down to two tag colours and a grey gap: the fewest shapes, for the smallest sizes.',
		body: watch({ cy: 596, r: 330, frame: 76, dialR: 220, dialW: 108, gap: 26, handLen: 160, handW: 64, hub: 58, button: false, crownW: 190, crownH: 92,
			segs: [[0, 160, 10], [160, 290, 14]] })
	},
	{
		id: 'B6-frost-frame', name: 'Frost frame', blurb: "B4 with the frame and crown in the app's frost blue, so the outline separates from the dark tile.",
		body: watch({ cy: 596, r: 330, frame: 76, frameColor: n[8], dialR: 220, dialW: 108, gap: 24, handLen: 160, handW: 64, hub: 58, button: false, crownW: 190, crownH: 92, segs: THREE })
	},
	{
		id: 'B7-no-tile', name: 'No tile (16 and 32 px only)', noTile: true,
		blurb: 'For the tiny sizes only: drop the rounded tile and let a pie-dial stopwatch fill the whole square. The big sizes keep a tiled design.',
		body: watch({ cy: 600, r: 352, frame: 96, dialR: 262, gap: 26, handLen: 196, handW: 64, hub: 58, pie: true, button: false, crownW: 220, crownH: 104, segs: THREE })
	}
];

for (const c of concepts) fs.writeFileSync(path.join(OUT, `${c.id}.svg`), svg(c.id, c.body, c.noTile));

const W = 60 + concepts.length * 570;
const sheet = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} 760" width="${W}" height="760">
<rect width="${W}" height="760" fill="${n[0]}"/>
${concepts.map((c, i) => {
	const inner = svg(c.id, c.body, c.noTile).replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
	const x = 60 + i * 570;
	return `<g transform="translate(${x} 60) scale(0.5)">${inner}</g>
<text x="${x + 256}" y="640" fill="${n[6]}" font-family="Inter, Segoe UI, sans-serif" font-size="40" font-weight="600" text-anchor="middle">${c.id.split('-')[0]}. ${c.name}</text>`;
}).join('\n')}
</svg>\n`;
fs.writeFileSync(path.join(OUT, 'all-concepts.svg'), sheet);

let browser;
try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ channel: 'msedge' }); }
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
const shot = async (c, s, file) => {
	const src = fs.readFileSync(path.join(OUT, `${c.id}.svg`), 'utf8');
	await page.setViewportSize({ width: s, height: s });
	await page.setContent(`<html><body style="margin:0;background:transparent">${src.replace('width="1024" height="1024"', `width="${s}" height="${s}"`)}</body></html>`);
	await page.screenshot({ path: file, omitBackground: true });
};
for (const c of concepts) {
	for (const s of [1024, 512, 256, 32, 16]) await shot(c, s, path.join(OUT, 'png', `${c.id}-${s}.png`));
}

const b64 = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;font-family:'Inter','Segoe UI',sans-serif;background:${n[0]};color:${n[6]};padding:40px 48px}
h1{font-size:30px;margin:0 0 6px} p.sub{color:${n[4]};margin:0 0 24px;font-size:16px}
.row{display:grid;grid-template-columns:280px 1fr 1fr;gap:24px;align-items:center;padding:18px 0;border-top:1px solid ${n[2]}}
.name{font-size:22px;font-weight:600}.blurb{color:${n[4]};font-size:15px;margin-top:6px;line-height:1.4}
.strip{display:flex;gap:22px;align-items:flex-end;padding:16px;border-radius:14px}
.dark{background:${n[1]}}.light{background:${n[6]}}
.px{image-rendering:pixelated}.cap{font-size:12px;color:${n[3]};text-align:center}
.hdr{color:${n[4]};font-size:14px}
</style></head><body>
<h1>App icon round 3: design B for small sizes</h1>
<p class="sub">Left: real sizes 128, 64, 32 and 16 px. Right: the actual 32 and 16 px renders blown up 4× so each pixel shows (how they look on a taskbar or tab).</p>
<div class="row" style="border:0;padding:0"><div></div><div class="hdr">Real size</div><div class="hdr">32 px and 16 px, each pixel enlarged</div></div>
${concepts.map((c) => {
	const svgUri = 'data:image/svg+xml;base64,' + Buffer.from(fs.readFileSync(path.join(OUT, `${c.id}.svg`))).toString('base64');
	const real = [128, 64, 32, 16].map((s) => `<img src="${svgUri}" width="${s}" height="${s}">`).join('');
	const p32 = b64(path.join(OUT, 'png', `${c.id}-32.png`)), p16 = b64(path.join(OUT, 'png', `${c.id}-16.png`));
	return `<div class="row"><div><div class="name">${c.id.split('-')[0]}. ${c.name}</div><div class="blurb">${c.blurb}</div></div>
<div class="strip dark">${real}<span style="width:12px"></span>${[64, 32, 16].map((s) => `<img src="${svgUri}" width="${s}" height="${s}">`).join('').replace(/^/, '<span style="display:flex;gap:16px;align-items:flex-end;background:' + n[6] + ';padding:10px;border-radius:10px">') + '</span>'}</div>
<div class="strip dark"><img class="px" src="${p32}" width="128" height="128"><img class="px" src="${p16}" width="128" height="128"></div></div>`;
}).join('\n')}
</body></html>`;
fs.writeFileSync(path.join(OUT, 'comparison.html'), html);
const p2 = await browser.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 2 });
await p2.setContent(html);
await p2.screenshot({ path: path.join(OUT, 'comparison.png'), fullPage: true });
await browser.close();
console.log('done');
