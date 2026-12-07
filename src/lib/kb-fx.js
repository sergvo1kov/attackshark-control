// Animated previews of the X68HE lighting effects: a tiny keyboard drawn on a canvas,
// each effect is a function of key position and time. One shared animation loop.

const COLS = 15; const ROWS = 5;
const tiles = new Set();
let raf = 0;

const hsl = (h, s, l) => {
	h = ((h % 360) + 360) % 360; const k = (n) => (n + h / 30) % 12; const a = s * Math.min(l, 1 - l);
	const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
	return [f(0) * 255, f(8) * 255, f(4) * 255];
};
const rnd = (seed) => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

// each effect: (x, y, t, st) => { v: 0..1, h?: hue for rainbow mode }
const FX = {
	0: () => ({ v: 0.04 }),
	1: () => ({ v: 1, h: 0 }),
	2: (x, y, t) => ({ v: 0.12 + 0.88 * (0.5 + 0.5 * Math.sin(t * 2.2)), h: t * 30 }),
	3: (x, y, t) => ({ v: 1, h: t * 80, rainbow: true }),
	4: (x, y, t) => ({ v: 0.25 + 0.75 * (0.5 + 0.5 * Math.sin((x * 2 - t * 0.9) * Math.PI * 2)), h: x * 360 - t * 140 }),
	5: (x, y, t, st) => { let v = 0; for (const p of st.points) { const d = Math.hypot((x - p.x) * 3, y - p.y); const r = (t - p.t) * 1.4; v = Math.max(v, Math.exp(-((d - r) ** 2) * 60) * Math.max(0, 1 - (t - p.t) / 1.6)); } return { v, h: t * 40 + x * 120 }; },
	6: (x, y, t, st) => { const k = st.key(x, y); const p = st.drops[k] ?? -9; return { v: Math.max(0, 1 - (t - p) / 1.2), h: k * 37 }; },
	7: (x, y, t, st) => { const idx = y * COLS * 0 + st.serp(x, y); const head = (t * 18) % (COLS * ROWS); let d = head - idx; if (d < 0) d += COLS * ROWS; return { v: d < 9 ? 1 - d / 9 : 0, h: idx * 6 }; },
	8: (x, y, t, st) => { const k = st.key(x, y); const p = st.press[k] ?? -9; return { v: Math.max(0.04, 1 - (t - p) / 0.6), h: k * 23 }; },
	9: (x, y, t) => ({ v: 0.15 + 0.85 * Math.max(0, Math.sin((Math.abs(x - 0.5) * 2 + t * 0.8) * Math.PI * 2)), h: Math.abs(x - 0.5) * 300 + t * 60 }),
	10: (x, y, t) => { const c = 0.5 + 0.38 * Math.sin(x * Math.PI * 2.4 - t * 3); return { v: Math.exp(-((y - c) ** 2) * 30), h: x * 240 + t * 50 }; },
	11: (x, y, t) => { const a = Math.atan2(y - 0.5, (x - 0.5) * 3); const d = Math.hypot((x - 0.5) * 3, y - 0.5); return { v: 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(a * 6 + d * 6 - t * 3)), h: (a / Math.PI) * 180 + t * 70, rainbow: true }; },
	12: (x, y, t) => { const pos = 0.5 + 0.5 * Math.sin(t * 1.6); return { v: Math.exp(-((x - pos) ** 2) * 120), h: t * 60 }; },
	14: (x, y, t, st) => { let v = 0; for (const p of st.points) { const age = t - p.t; if (Math.abs(y - p.y) < 0.12) v = Math.max(v, Math.exp(-((Math.abs(x - p.x) - age * 1.3) ** 2) * 200) * Math.max(0, 1 - age)); } return { v, h: t * 90 }; },
	15: (x, y, t) => { const d = Math.hypot((x - 0.5) * 3, y - 0.5); return { v: 0.2 + 0.8 * Math.max(0, Math.sin(d * 9 - t * 5)), h: d * 200 - t * 80 }; },
	16: (x, y, t, st) => { const k = st.key(x, y); const ph = st.phase[k]; return { v: 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 4 + ph * 9)), h: ph * 360 + t * 40, rainbow: true }; },
	17: (x, y, t, st) => { const c = Math.round(x * (COLS - 1)); const head = ((t * 1.3 + st.phase[c]) % 1.6) - 0.3; const d = head - y; return { v: d >= 0 && d < 0.6 ? 1 - d / 0.6 : 0, h: c * 24 }; },
	18: (x, y, t) => { const u = (x * 3 - y + t * 2.2) % 3; const d = u < 0 ? u + 3 : u; return { v: d < 0.9 ? Math.pow(1 - d / 0.9, 2) : 0, h: x * 200 + t * 40 }; },
	19: (x, y, t, st) => { const k = st.key(x, y); const p = st.press[k] ?? -9; return { v: Math.min(1, 0.05 + (t - p) / 0.8), h: k * 23 }; },
	23: (x, y, t) => { const dir = y % 2 ? 1 : -1; const u = ((x * dir + t * 0.6 * dir) % 1 + 1) % 1; return { v: u < 0.3 ? 1 : 0.06, h: y * 70 + t * 40 }; },
	24: (x, y, t, st) => { let v = 0; let h = 0; for (const p of st.bursts) { const age = t - p.t; const d = Math.hypot((x - p.x) * 3, y - p.y); const r = age * 1.2; const w = Math.exp(-((d - r) ** 2) * 40) * Math.max(0, 1 - age / 1.3); if (w > v) { v = w; h = p.h; } } return { v, h, rainbow: true }; },
};

function makeState(seed) {
	const r = rnd(seed);
	const st = {
		points: [], drops: {}, press: {}, bursts: [], phase: Array.from({ length: COLS * ROWS }, () => r()), next: 0,
		key: (x, y) => Math.round(y * (ROWS - 1)) * COLS + Math.round(x * (COLS - 1)),
		serp: (x, y) => { const row = Math.round(y * (ROWS - 1)); const col = Math.round(x * (COLS - 1)); return row * COLS + (row % 2 ? COLS - 1 - col : col); },
		tick(t) {
			if (t < this.next) return;
			this.next = t + 0.18 + r() * 0.35;
			const k = Math.floor(r() * COLS * ROWS);
			this.drops[k] = t; this.press[k] = t;
			this.points.push({ x: (k % COLS) / (COLS - 1), y: Math.floor(k / COLS) / (ROWS - 1), t });
			if (r() < 0.5) this.bursts.push({ x: 0.15 + r() * 0.7, y: 0.2 + r() * 0.6, t, h: r() * 360 });
			this.points = this.points.filter((p) => t - p.t < 2); this.bursts = this.bursts.filter((p) => t - p.t < 1.4);
		},
	};
	return st;
}

function draw(tile, now) {
	const { canvas, mode, opts } = tile;
	if (!canvas.isConnected) { tiles.delete(tile); return; }
	const ctx = canvas.getContext('2d');
	const dpr = window.devicePixelRatio || 1;
	const W = canvas.clientWidth; const H = canvas.clientHeight;
	if (canvas.width !== Math.round(W * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	ctx.clearRect(0, 0, W, H);
	const o = opts();
	const t = (now / 1000) * (0.45 + o.speed * 0.3);
	tile.st.tick(t);
	const fx = FX[mode] ?? FX[1];
	const gap = 2.2; const cw = (W - gap * (COLS + 1)) / COLS; const ch = (H * 0.62 - gap * (ROWS + 1)) / ROWS; const top = H * 0.08;
	for (let r = 0; r < ROWS; r++) {
		for (let c = 0; c < COLS; c++) {
			const x = c / (COLS - 1); const y = r / (ROWS - 1);
			const e = fx(x, y, t, tile.st);
			const v = Math.max(0, Math.min(1, e.v)) * (0.35 + o.bright * 0.1625);
			let rgb;
			if ((o.dazzle || e.rainbow) && mode !== 1 && mode !== 0) rgb = hsl(e.h ?? 0, 0.9, 0.58);
			else if (mode === 0) rgb = [255, 255, 255];
			else rgb = [o.rgb.r, o.rgb.g, o.rgb.b];
			const px = gap + c * (cw + gap); const py = top + gap + r * (ch + gap);
			ctx.fillStyle = `rgba(255,255,255,0.05)`;
			ctx.beginPath(); ctx.roundRect(px, py, cw, ch, 2.5); ctx.fill();
			if (v > 0.01) {
				ctx.fillStyle = `rgba(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0},${v})`;
				ctx.shadowColor = `rgba(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0},${v * 0.9})`; ctx.shadowBlur = 6 * v;
				ctx.beginPath(); ctx.roundRect(px, py, cw, ch, 2.5); ctx.fill();
				ctx.shadowBlur = 0;
			}
		}
	}
}

let last = 0;
function loop(now) {
	if (now - last >= 33) { // ~30 fps is plenty for previews
		last = now;
		for (const tile of [...tiles]) { if (!tile.canvas.isConnected) tiles.delete(tile); else if (tile.canvas.offsetParent !== null) draw(tile, now); }
	}
	raf = tiles.size ? requestAnimationFrame(loop) : 0;
}

/** Attach an animated preview of `mode` to a canvas. `opts()` returns { rgb, dazzle, speed 0..4, bright 0..4 }. */
export function attachFx(canvas, mode, opts) {
	tiles.add({ canvas, mode, opts, st: makeState(mode * 7919 + 13) });
	if (!raf) raf = requestAnimationFrame(loop);
}

/**
 * Live preview of the current effect on a real keyboard drawing: every key's under-glow (--kled)
 * follows the effect. `keys` = [{ el, x, y }] with x, y normalised to 0..1. Stops by itself once the
 * board leaves the page.
 */
export function animateBoard(board, keys, mode, opts) {
	const st = makeState(mode * 7919 + 13); const fx = FX[mode] ?? FX[1];
	let lastT = 0;
	const frame = (now) => {
		if (!board.isConnected) return;
		if (board.offsetParent !== null && now - lastT >= 45) {
			lastT = now;
			const o = opts(); const t = (now / 1000) * (0.45 + o.speed * 0.3); st.tick(t);
			for (const k of keys) {
				const e = fx(k.x, k.y, t, st);
				const v = Math.max(0, Math.min(1, e.v)) * (0.45 + o.bright * 0.1375);
				let rgb;
				if ((o.dazzle || e.rainbow) && mode !== 1 && mode !== 0) rgb = hsl(e.h ?? 0, 0.9, 0.58);
				else rgb = [o.rgb.r, o.rgb.g, o.rgb.b];
				k.el.style.setProperty('--kled', `rgba(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0},${v.toFixed(2)})`);
			}
		}
		requestAnimationFrame(frame);
	};
	requestAnimationFrame(frame);
}
