// AttackShark Control Center — UI
import { t, tMaybe, translateDom, LANGS, lang, setLang, locale } from './lib/i18n.js';
import {
	SharkDevice, X11_BUTTONS, FirmwareAction as FA, MacroType, DPIChangeIndication, MOUSE_CODES, MOUSE_CODE_NAMES,
} from './lib/device.js';
import { codeToUsage, usageLabel, modsFromEvent, comboLabel, isModifierCode } from './lib/keys.js';
import { initKeyboard, kb } from './kb-ui.js';

const T = globalThis.__TAURI__;
const isTauri = !!T?.core;
const REPO = 'sergvo1kov/attackshark-control';
const dev = new SharkDevice();

/* ============================== helpers ============================== */
const ready = () => !!(dev.state.connected && dev.state.dpi && dev.state.light && Object.keys(dev.state.slots).length);
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => v.toString(16).padStart(2, '0')).join('');
const fromHex = (x) => ({ r: parseInt(x.slice(1, 3), 16), g: parseInt(x.slice(3, 5), 16), b: parseInt(x.slice(5, 7), 16) });
const rgbStr = (c) => `${c.r}, ${c.g}, ${c.b}`;
const fmtNum = (n) => n.toLocaleString(locale());
const invoke = (cmd, args) => (isTauri ? T.core.invoke(cmd, args) : Promise.resolve(null));
const store = {
	get(k, d) { try { const v = localStorage.getItem('asc.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
	set(k, v) { try { localStorage.setItem('asc.' + k, JSON.stringify(v)); } catch {} },
};
// Buttons don't take focus on a mouse click, so Space / Enter (e.g. while testing keys) can't re-press them.
document.addEventListener('mousedown', (e) => {
	if (e.button !== 0 || !e.target.closest('button, [role="button"]') || e.target.closest('input, select, textarea, [contenteditable]')) return;
	e.preventDefault();
	const a = document.activeElement; if (a && a !== document.body && a.matches('input, select, textarea')) a.blur(); // still commit a typed value
});

/* ------------------------------ appearance ------------------------------ */
/** The app icon (rounded tile + white D-pad) drawn in a given accent colour. */
function drawLogo(size, rgb) {
	const S = 1024; const cv = document.createElement('canvas'); cv.width = cv.height = size;
	const g = cv.getContext('2d'); g.scale(size / S, size / S);
	const hslOf = ({ r, g: gg, b }) => { r /= 255; gg /= 255; b /= 255; const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), d = mx - mn; let h = 0; if (d) h = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4; return [(h * 60 + 360) % 360, d ? 0.85 : 0, (mx + mn) / 2]; };
	const [h] = hslOf(rgb); const sat = rgb.r === rgb.g && rgb.g === rgb.b ? 0 : 85;
	const tile = new Path2D(); tile.roundRect(40, 40, S - 80, S - 80, 230);
	const lg = g.createLinearGradient(40, 40, S - 40, S - 40);
	lg.addColorStop(0, `hsl(${h - 18}, ${sat}%, 66%)`); lg.addColorStop(0.55, `hsl(${h}, ${sat}%, 55%)`); lg.addColorStop(1, `hsl(${h + 22}, ${sat}%, 42%)`);
	g.save(); g.clip(tile);
	g.fillStyle = lg; g.fillRect(0, 0, S, S);
	const blob = (x, y, r, col) => { const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, S, S); };
	blob(200, 900, 520, `hsla(${h + 40}, ${sat}%, 62%, 0.55)`); blob(900, 120, 480, `hsla(${h - 40}, ${sat}%, 72%, 0.45)`);
	g.fillStyle = 'rgba(255,255,255,0.22)'; const hl = new Path2D(); hl.roundRect(40, 40, S - 80, S * 0.5, 230); g.fill(hl);
	g.restore();
	g.lineWidth = 10; g.strokeStyle = 'rgba(255,255,255,0.55)'; const rim = new Path2D(); rim.roundRect(44, 44, S - 88, S - 88, 226); g.stroke(rim);
	// D-pad: two rounded bars, split by diagonal gaps
	const c = S / 2, arm = 190, half = 330, rr = 60;
	const pad = document.createElement('canvas'); pad.width = pad.height = S; const p = pad.getContext('2d');
	p.fillStyle = '#fff'; p.beginPath(); p.roundRect(c - arm / 2, c - half, arm, half * 2, rr); p.roundRect(c - half, c - arm / 2, half * 2, arm, rr); p.fill();
	p.globalCompositeOperation = 'destination-out'; p.lineWidth = 44; p.lineCap = 'butt';
	p.beginPath(); p.moveTo(c - 175, c - 175); p.lineTo(c + 175, c + 175); p.moveTo(c - 175, c + 175); p.lineTo(c + 175, c - 175); p.stroke();
	g.save(); g.shadowColor = `hsla(${h}, 60%, 15%, 0.45)`; g.shadowBlur = 52; g.shadowOffsetY = 18; g.drawImage(pad, 0, 0); g.restore();
	return cv;
}
let iconT = 0; let iconFor = null;
/** Recolour the titlebar logo, window icon and tray icon to a fixed accent; 'device' keeps the original icon. */
function applyAppIcon(accent) {
	if (accent === iconFor) return; iconFor = accent;
	const logo = $('.brand-logo');
	if (accent === 'device') { if (logo) logo.src = 'assets/logo.png'; }
	else if (logo) logo.src = drawLogo(96, fromHexSafe(accent)).toDataURL();
	if (!isTauri) return;
	clearTimeout(iconT);
	iconT = setTimeout(async () => {
		try {
			const blob = accent === 'device' ? await (await fetch('assets/logo.png')).blob() : await new Promise((r) => drawLogo(128, fromHexSafe(accent)).toBlob(r, 'image/png'));
			await invoke('set_app_icon', { png: Array.from(new Uint8Array(await blob.arrayBuffer())) });
		} catch {}
	}, 400);
}

const fromHexSafe = (x) => { const m = /^#?([0-9a-f]{6})$/i.exec(x || ''); const n = m ? parseInt(m[1], 16) : 0x7c5cff; return { r: n >> 16, g: (n >> 8) & 255, b: n & 255 }; };
let deviceAccent = null; // last accent reported by the device (DPI stage / keyboard LED)
const ACCENTS = ['#ff6a1a', '#ff3b5c', '#ff4fd8', '#8b5cf6', '#3b82f6', '#19c3ff', '#22d38a', '#f5c518'];
const LOOK_DEFAULT = { theme: 'dark', effect: 'acrylic', tint: 42, blur: 100, glass: 100, glow: 100, bg: 'flow', palette: 'auto', style: 'glass', accent: 'device' };
// background glow colours; 'auto' follows the device accent colour
const PALETTES = {
	ocean: ['#1e6bff', '#19d3ff', '#3dffc2'],
	sunset: ['#ff5e3a', '#ff2e88', '#ffc24d'],
	aurora: ['#3dffa8', '#7c5cff', '#19d3ff'],
	neon: ['#ff2bd6', '#6a3dff', '#00f0ff'],
	mono: ['#8b93b8', '#c9cfe8', '#5a6288'],
};
const look = () => {
	const l = { ...LOOK_DEFAULT, ...store.get('look', {}) };
	if (l.effect !== 'none') l.effect = 'acrylic'; // Mica / Blur were removed: they looked the same and lagged on drag
	return l;
};
const lightMq = matchMedia('(prefers-color-scheme: light)');
function applyLook(l = look()) {
	const root = document.documentElement;
	const light = l.theme === 'light' || (l.theme === 'system' && lightMq.matches);
	root.classList.toggle('light', light);
	root.dataset.bg = l.bg;
	root.style.setProperty('--blur-k', (l.blur / 100).toFixed(2));
	root.style.setProperty('--glass-k', (l.glass / 100).toFixed(2));
	// without the system blur the desktop shows through sharply, so the window needs a much denser base
	root.style.setProperty('--tint-a', (l.effect === 'none' ? 0.72 + 0.28 * (l.tint / 100) : l.tint / 100).toFixed(2));
	root.style.setProperty('--blob-k', (l.glow / 100).toFixed(2));
	root.classList.toggle('studio', l.style === 'studio');
	if (document.readyState !== 'loading') applyAppIcon(l.accent); else addEventListener('DOMContentLoaded', () => applyAppIcon(l.accent), { once: true });
	if (l.accent !== 'device') applyAccent(fromHexSafe(l.accent));
	else if (deviceAccent) applyAccent(deviceAccent);
	const pal = PALETTES[l.palette];
	['--blob1', '--blob2', '--blob3'].forEach((v, i) => (pal ? root.style.setProperty(v, pal[i]) : root.style.removeProperty(v)));
	const wantEffect = l.style === 'studio' ? 'none' : l.effect; // Studio has a solid background: no system blur needed
	if (isTauri && wantEffect !== appliedEffect) {
		appliedEffect = wantEffect;
		const w = T.window.getCurrentWindow();
		const fx = wantEffect === 'none' ? null : ['acrylic', 'blur'];
		(fx ? w.setEffects({ effects: fx }) : w.clearEffects()).catch(() => {});
	}
}
let appliedEffect = 'acrylic'; // set in tauri.conf.json
function setLook(patch) { const l = { ...look(), ...patch }; store.set('look', l); applyLook(l); }
lightMq.addEventListener?.('change', () => applyLook());
applyLook();

const ICON = {
	cable: '<svg viewBox="0 0 24 24"><path d="M7 3v5M11 3v5M5 8h8v3a4 4 0 0 1-8 0zM9 15v2a4 4 0 0 0 4 4h2a4 4 0 0 0 4-4V5" /></svg>',
	wireless: '<svg viewBox="0 0 24 24"><path d="M5 12.5a10 10 0 0 1 14 0M8 15.5a5.6 5.6 0 0 1 8 0" /><circle cx="12" cy="19" r="1.2" /><path d="M2 9.5a14.5 14.5 0 0 1 20 0" /></svg>',
	bolt: '<svg viewBox="0 0 24 24"><path d="M13 3 5 14h6l-1 7 8-11h-6z" /></svg>',
	edit: '<svg viewBox="0 0 24 24"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z" /></svg>',
	chev: '<svg class="chev" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6" /></svg>',
	refresh: '<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6" /></svg>',
	plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>',
	trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>',
	down: '<svg viewBox="0 0 24 24"><path d="M12 4v12M6 11l6 6 6-6M5 20h14" /></svg>',
};

/* ============================== controls ============================== */
function toggle(on, onChange) {
	const el = h(`<button class="toggle ${on ? 'on' : ''}" role="switch" aria-checked="${on}"></button>`);
	el.addEventListener('click', () => { const v = !el.classList.contains('on'); el.classList.toggle('on', v); el.setAttribute('aria-checked', v); onChange(v); });
	return el;
}

function seg(options, value, onChange, cls = '') {
	const el = h(`<div class="seg ${cls}"><i class="thumb"></i></div>`);
	const thumb = el.firstElementChild;
	const place = (animate = true) => {
		const b = el.querySelector('button.active');
		if (!b) { thumb.style.opacity = 0; return; }
		thumb.style.opacity = 1;
		if (!animate) thumb.style.transition = 'none';
		thumb.style.width = b.offsetWidth + 'px';
		thumb.style.transform = `translateX(${b.offsetLeft}px)`;
		if (!animate) requestAnimationFrame(() => (thumb.style.transition = ''));
	};
	for (const o of options) {
		const b = h(`<button class="${o.v === value ? 'active' : ''}">${o.label}${o.sub ? `<span class="seg-sub">${o.sub}</span>` : ''}</button>`);
		b.addEventListener('click', () => {
			if (b.classList.contains('active')) return;
			el.querySelectorAll('button').forEach((x) => x.classList.remove('active'));
			b.classList.add('active'); place(); onChange(o.v);
		});
		el.appendChild(b);
	}
	new ResizeObserver(() => place(false)).observe(el);
	return el;
}

function range({ min, max, step = 1, value, fmt = (v) => v, unit = '', onInput, onChange, color, edit = false }) {
	const wrap = h(`<div class="range-row"><div class="range ${color ? 'colorful' : ''}"><input type="range" min="${min}" max="${max}" step="${step}" value="${value}"></div><div class="range-val num"></div></div>`);
	const input = wrap.querySelector('input'); const box = wrap.querySelector('.range'); const out = wrap.querySelector('.range-val');
	if (color) box.style.setProperty('--c', color);
	let num = null;
	if (edit) {
		// the value next to the slider is a text field: type a number, Enter or click away to apply
		out.innerHTML = `<input class="range-num num" inputmode="numeric" maxlength="6"><span class="range-unit"></span>`;
		num = out.firstElementChild;
		const commit = () => {
			const raw = parseFloat(num.value.replace(',', '.').replace(/[^0-9.\-]/g, ''));
			if (Number.isFinite(raw)) { input.value = Math.min(max, Math.max(min, Math.round(raw / step) * step)); onInput?.(Number(input.value)); onChange?.(Number(input.value)); }
			sync();
		};
		num.addEventListener('focus', () => { num.value = String(Number(input.value)); num.select(); });
		num.addEventListener('keydown', (e) => { if (e.key === 'Enter') num.blur(); else if (e.key === 'Escape') { num.value = ''; num.blur(); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); input.value = Number(input.value) + (e.key === 'ArrowUp' ? step : -step); onInput?.(Number(input.value)); sync(); num.value = String(Number(input.value)); } });
		num.addEventListener('blur', commit);
	}
	const sync = () => {
		const v = Number(input.value); box.style.setProperty('--p', ((v - min) / (max - min)) * 100 + '%');
		if (num) { if (document.activeElement !== num) num.value = fmt(v); }
		else out.innerHTML = `${fmt(v)}${unit ? `<small>${unit}</small>` : ''}`;
	};
	input.addEventListener('input', () => { sync(); onInput?.(Number(input.value)); });
	input.addEventListener('change', () => onChange?.(Number(input.value)));
	sync();
	wrap.set = (v) => { input.value = v; sync(); };
	return wrap;
}

function card(inner = '', cls = '') { return h(`<div class="glass lit card ${cls}">${inner}</div>`); }
function row(label, hint, control) {
	const r = h(`<div class="card-row"><div><div class="label">${label}</div>${hint ? `<div class="hint">${hint}</div>` : ''}</div></div>`);
	r.appendChild(control); return r;
}

/* pointer-following light on glass */
document.addEventListener('pointermove', (e) => {
	const g = e.target.closest?.('.glass.lit'); if (!g) return;
	const r = g.getBoundingClientRect();
	g.style.setProperty('--mx', e.clientX - r.left + 'px'); g.style.setProperty('--my', e.clientY - r.top + 'px');
});

/* toasts */
function toast(text, err = false) {
	text = tMaybe(text);
	const t = h(`<div class="toast ${err ? 'err' : ''}"><i></i><span>${esc(text)}</span></div>`);
	$('#toasts').appendChild(t);
	setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, err ? 4200 : 2200);
}

/* sheet (modal) */
let sheetClose = null;
function openSheet(title, body, foot, onClose) {
	const sheet = $('#sheet'); const scrim = $('#scrim');
	sheet.innerHTML = `<div class="sheet-head"><h2>${title}</h2><button class="icon-btn" data-x><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><div class="sheet-body"></div><div class="sheet-foot"></div>`;
	sheet.querySelector('.sheet-body').appendChild(body);
	if (foot) sheet.querySelector('.sheet-foot').appendChild(foot); else sheet.querySelector('.sheet-foot').remove();
	sheet.hidden = false; scrim.hidden = false; sheet.classList.remove('out'); scrim.classList.remove('out');
	const close = () => {
		sheet.classList.add('out'); scrim.classList.add('out');
		setTimeout(() => { sheet.hidden = true; scrim.hidden = true; sheet.innerHTML = ''; }, 220);
		sheetClose = null; document.removeEventListener('keydown', onEsc);
		onClose?.();
	};
	const onEsc = (e) => { if (e.key === 'Escape' && !sheet.querySelector('.capture:focus')) close(); };
	document.addEventListener('keydown', onEsc);
	sheet.querySelector('[data-x]').onclick = close; scrim.onclick = close;
	sheetClose = close;
	return close;
}

function confirmSheet(title, text, okLabel, danger = false) {
	return new Promise((resolve) => {
		const foot = h(`<div style="display:flex;gap:10px"><button class="btn ghost">${t('Отмена')}</button><button class="btn ${danger ? 'danger' : 'primary'}">${okLabel}</button></div>`);
		const close = openSheet(title, h(`<p style="margin:0;color:var(--text-2);font-weight:400">${text}</p>`), foot);
		const [no, yes] = foot.querySelectorAll('button');
		no.onclick = () => { close(); resolve(false); }; yes.onclick = () => { close(); resolve(true); };
	});
}

/* color picker sheet */
const PRESETS = ['#ff2d55', '#ff6b00', '#ffd60a', '#32d74b', '#00e5c0', '#19d3ff', '#0a84ff', '#5e5ce6', '#bf5af2', '#ff4fd8', '#ffffff', '#ff8fa3'];
function pickColor(current, onPick) {
	const body = h(`<div><div class="swatches" style="gap:14px"></div><div style="margin-top:18px" class="range-row"><span class="hint" style="margin:0;min-width:60px">${t('Оттенок')}</span></div></div>`);
	const sw = body.querySelector('.swatches');
	for (const c of PRESETS) {
		const b = h(`<button class="swatch ${c === current ? 'sel' : ''}" style="--c:${c};width:40px;height:40px"></button>`);
		b.onclick = () => { onPick(c); close(); }; sw.appendChild(b);
	}
	const custom = h(`<button class="swatch custom" style="width:40px;height:40px" title="${t('Свой цвет')}"></button>`);
	custom.onclick = () => { const n = $('#nativeColor'); n.value = current; n.oninput = () => onPick(n.value); n.click(); };
	sw.appendChild(custom);
	// hue slider
	const toHex = (hue) => { const f = (n) => { const k = (n + hue / 30) % 12; const v = 1 - Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(v * 255).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; };
	const hr = range({ min: 0, max: 359, value: 260, fmt: () => '', onInput: (v) => onPick(toHex(v)) });
	hr.querySelector('.range input').style.cssText = '';
	hr.querySelector('.range').style.cssText = '--p:0%';
	hr.querySelector('.range input').classList.add('hue');
	const style = h(`<style>.hue::-webkit-slider-runnable-track{background:linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)!important}</style>`);
	body.lastElementChild.appendChild(hr); body.appendChild(style);
	const close = openSheet(t('Цвет'), body);
}

/* ============================== accent ============================== */
/** Accent from the device (DPI stage / keyboard LED); ignored while the user picked a fixed accent. */
function setAccent(c) {
	if (!c) return; deviceAccent = c;
	if (look().accent === 'device') applyAccent(c);
}
function applyAccent(c) {
	if (!c) return;
	// keep the hue of the DPI colour but tame saturation/lightness so pure RGB values don't burn the eyes
	let r = c.r / 255, g = c.g / 255, b = c.b / 255;
	const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
	let hue = 255;
	if (d > 0.08) {
		hue = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
		hue = (hue * 60 + 360) % 360;
	}
	const hsl = (H, S, L) => { const k = (n) => (n + H / 30) % 12; const a = S * Math.min(L, 1 - L); const f = (n) => Math.round(255 * (L - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))); return [f(0), f(8), f(4)]; };
	const [R, G, B] = hsl(hue, 0.72, 0.6);
	const [R2, G2, B2] = hsl((hue + 40) % 360, 0.8, 0.62);
	const root = document.documentElement.style;
	root.setProperty('--accent', `rgb(${R}, ${G}, ${B})`);
	root.setProperty('--accent-rgb', `${R}, ${G}, ${B}`);
	root.setProperty('--accent-2', `rgb(${R2}, ${G2}, ${B2})`);
}
const stageColor = (i) => dev.state.dpi?.getRGB(i) ?? { r: 124, g: 92, b: 255 };
const accentFromState = () => { const d = dev.state.dpi; if (d) setAccent(stageColor(d.getCurrentStage())); };

/* ============================== navigation ============================== */
let page = 'home';
let device = store.get('device', 'mouse');
const RENDER = {};
let kbApi = null;
function go(p, force = false) {
	if (p === page && !force) return;
	kbApi?.onPageLeave?.(page, p);
	const prev = $(`#page-${page}`); const next = $(`#page-${p}`);
	const swap = () => {
		$$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.page === p));
		moveIndicator();
		if (prev && prev !== next) { prev.classList.remove('enter', 'leave'); prev.hidden = true; }
		page = p;
		RENDER[p]?.(next);
		next.hidden = false; next.scrollTop = 0;
		next.classList.remove('enter'); void next.offsetWidth; next.classList.add('enter');
		clearTimeout(next._enterT); next._enterT = setTimeout(() => next.classList.remove('enter'), 950);
	};
	// Cross-fade whole-window snapshots: fading the page itself (opacity) makes nested glass flash light.
	if (prev && prev !== next && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
		try { document.startViewTransition(swap); return; } catch {}
	}
	swap();
}
function moveIndicator() {
	const a = $('.nav-item.active'); if (!a) { $('#navIndicator').style.opacity = 0; return; }
	$('#navIndicator').style.opacity = 1;
	$('#navIndicator').style.transform = `translateY(${a.offsetTop}px)`;
}
$$('.nav-item').forEach((b) => b.addEventListener('click', () => go(b.dataset.page)));
const DEV_HOME = { mouse: 'home', kb: 'kb-home' };
function setDevice(d, navigate = true) {
	device = d; store.set('device', d);
	$$('.nav-item').forEach((b) => (b.hidden = !(b.dataset.dev === 'both' || b.dataset.dev === d)));
	renderSwitch(); renderProfiles(); updateOffline(); updateSync();
	if (d === 'kb') setAccent(kb.state.led && !kb.state.led.dazzle ? kb.state.led.rgb : { r: 124, g: 92, b: 255 }); else accentFromState();
	if (navigate) go(DEV_HOME[d], true); else requestAnimationFrame(moveIndicator);
}
/** Devices as a list in the sidebar: icon, model and connection status. */
function renderSwitch() {
	const box = $('#devSwitch'); box.innerHTML = `<div class="side-label dev-label">${t('Устройства')}</div>`;
	const mouseIco = '<svg viewBox="0 0 24 24"><rect x="6.5" y="3" width="11" height="18" rx="5.5"/><path d="M12 3v6"/></svg>';
	const kbIco = '<svg viewBox="0 0 24 24"><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M8 14h8"/></svg>';
	const ms = dev.state; const ks = kb.state;
	const mStatus = !ms.connected ? t('Не подключена') : ms.demo ? t('Демо-режим') : `${t('Подключена')} · ${ms.mode === 'wired' ? t('кабель') : '2.4G'}${ms.battery ? ` · ${ms.battery.percent}%` : ''}`;
	const kStatus = !ks.connected ? t('Не подключена') : ks.demo ? t('Демо-режим') : `${t('Подключена')} · USB`;
	for (const [id, ico, name, on, status] of [['mouse', mouseIco, 'X11', ms.connected, mStatus], ['kb', kbIco, 'X68HE', ks.connected, kStatus]]) {
		const b = h(`<button class="dev-item ${device === id ? 'active' : ''} ${on ? 'on' : ''}">${ico}<span class="dev-txt"><b>${name}</b><small><i class="dev-dot ${on ? 'on' : ''}"></i>${status}</small></span></button>`);
		b.onclick = () => setDevice(id);
		box.appendChild(b);
	}
}
const rerender = () => { const el = $(`#page-${page}`); RENDER[page]?.(el); updateOffline(); };
function updateOffline() {
	const shared = page === 'games' || page === 'settings';
	const conn = device === 'kb' ? kb.state.connected : dev.state.connected;
	$('#offline').hidden = conn || shared;
	$('#offlineText').textContent = device === 'kb' ? t('Подключите Attack Shark X68HE кабелем USB.') : t('Подключите Attack Shark X11 кабелем или вставьте 2.4G-ресивер и включите мышь.');
	if (!conn) $('#offlineTitle').textContent = device === 'kb' ? t('Ищем клавиатуру…') : t('Ищем мышь…');
	$('.radar-mouse').outerHTML = device === 'kb'
		? '<svg viewBox="0 0 90 56" class="radar-mouse kbd-ico"><rect x="3" y="3" width="84" height="50" rx="9"/><path d="M17 20h.01M29 20h.01M41 20h.01M53 20h.01M65 20h.01M73 20h.01M23 32h.01M35 32h.01M47 32h.01M59 32h.01M68 32h.01M27 42h36"/></svg>'
		: '<svg viewBox="0 0 60 90" class="radar-mouse"><rect x="4" y="4" width="52" height="82" rx="26" /><path d="M30 4v26M4 32h52" /></svg>';
}

/* ============================== title bar ============================== */
if (isTauri) {
	const w = T.window.getCurrentWindow();
	$('#winMin').onclick = () => w.minimize();
	$('#winMax').onclick = () => w.toggleMaximize();
	$('#winClose').onclick = () => w.close();
} else {
	document.body.classList.add('web');
	$('.win-controls').style.visibility = 'hidden';
}

function updatePill() {
	const s = dev.state; const pill = $('#devicePill'); const k = kb.state;
	const any = s.connected || k.connected; const demo = (s.connected && s.demo) || (k.connected && k.demo);
	pill.classList.toggle('on', any && !demo); pill.classList.toggle('demo', demo);
	const parts = [];
	if (s.connected) parts.push(`X11 · ${s.mode === 'wired' ? t('кабель') : '2.4G'}`);
	if (k.connected) parts.push('X68HE');
	$('#pillText').textContent = any ? `${demo ? ('' + t('Демо ·') + ' ') : ''}${parts.join('  ·  ')}` : t('Устройства не подключены');
	const b = $('#pillBatt');
	if (s.connected && s.battery) {
		b.hidden = false;
		b.innerHTML = `${s.battery.status === 3 ? '⚡ ' : ''}<span class="num">${s.battery.percent}%</span>`;
	} else b.hidden = true;
}

/* ============================== profiles ============================== */
function renderProfiles() {
	const box = $('#profiles'); box.innerHTML = '';
	if (device === 'kb') {
		box.style.gridTemplateColumns = 'repeat(4, 1fr)';
		for (let p = 0; p < 4; p++) {
			const b = h(`<button class="profile-chip ${kb.state.profile === p ? 'active' : ''}" ${!kb.state.connected ? 'disabled' : ''}>${p + 1}</button>`);
			b.onclick = async () => { if (kb.state.profile === p) return; try { await kb.setProfile(p); renderProfiles(); toast(t('Профиль клавиатуры {0}', p + 1)); } catch { toast(t('Не удалось переключить профиль'), true); } };
			box.appendChild(b);
		}
		return;
	}
	box.style.gridTemplateColumns = '';
	for (let p = 1; p <= 5; p++) {
		const b = h(`<button class="profile-chip ${dev.state.profile === p ? 'active' : ''}" ${!dev.state.connected ? 'disabled' : ''} title="Профиль ${p}">${p}</button>`);
		b.onclick = async () => {
			if (dev.state.profile === p) return;
			try { await dev.switchProfile(p); toast(t('Профиль {0} активен', p)); } catch (e) { toast(t('Не удалось переключить профиль'), true); }
		};
		box.appendChild(b);
	}
}

/* ============================== art ============================== */
const DEFS_SRC = `<defs>
	<linearGradient id="shellGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="rgba(255,255,255,.34)"/><stop offset=".55" stop-color="rgba(255,255,255,.08)"/><stop offset="1" stop-color="rgba(255,255,255,.16)"/></linearGradient>
	<linearGradient id="shellGrad2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="rgba(255,255,255,.18)"/><stop offset="1" stop-color="rgba(255,255,255,.04)"/></linearGradient>
	<linearGradient id="battGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3dffa8"/><stop offset="1" stop-color="#19d3ff"/></linearGradient>
	<radialGradient id="ledGlow"><stop offset="0" style="stop-color:var(--led, #7c5cff);stop-opacity:.55"/><stop offset="1" style="stop-color:var(--led, #7c5cff);stop-opacity:0"/></radialGradient>
	<linearGradient id="battFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(61,255,168,.35)"/><stop offset="1" stop-color="rgba(61,255,168,0)"/></linearGradient>
</defs>`;
const DEFS = '';
document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${DEFS_SRC}</svg>`);
/* Attack Shark X11, top view. Silhouette traced from the real mouse; drawn in the app's glass style. */
const X11_SHELL = 'M105 5C150 5 188 12 198 38C202 52 201 78 201 120C201 180 206 236 206 284C206 352 166 395 105 395C44 395 4 352 4 284C4 236 9 180 9 120C9 78 8 52 12 38C22 12 60 5 105 5Z';
const X11_LEFT = 'M101 7C64 7 24 13 13 38C9 52 9 80 9 120L9.5 176C40 181 72 183 101 183Z';
const X11_RIGHT = 'M109 7C146 7 186 13 197 38C201 52 201 80 201 120L200.5 176C170 181 138 183 109 183Z';
const mouseColor = () => store.get('mouseColor', 'white');
const MOUSE_SKINS = [['white', t('Белая')], ['black', t('Чёрная')], ['red', t('Красная')]];
const KB_SKINS = [['light', t('Белая')], ['dark', t('Чёрная')]];
/** First connection of a device: ask which colour it is (white is pre-selected). */
/** 2.4G receiver: after installing the app the mouse may not move until the receiver is replugged. */
function dongleTip(then) {
	const body = h(`<div><p class="sub" style="margin:0">${t('Если после установки программы мышь не двигает курсор, переподключите ресивер:')}</p>
		<ol class="tip-steps"><li>${t('Выньте 2.4G-ресивер из USB-порта')}</li><li>${t('Подождите 1–2 секунды')}</li><li>${t('Вставьте его обратно')}</li></ol>
		<p class="hint" style="margin:10px 0 0">${t('Иногда это нужно сделать дважды. Обычно такое бывает только один раз, сразу после установки.')}</p></div>`);
	const ok = h(`<button class="btn primary">${t('Понятно')}</button>`);
	const close = openSheet(t('Мышь не двигается?'), body, ok, then);
	ok.onclick = () => close();
}
function firstMouseConnect() {
	if (dev.state.mode === 'wireless' && !store.get('dongleTipShown', false)) { store.set('dongleTipShown', true); dongleTip(() => setTimeout(() => askSkin('mouse'), 350)); }
	else askSkin('mouse');
}
function askSkin(kind) {
	const key = kind === 'mouse' ? 'mouseColorAsked' : 'kbColorAsked';
	if (store.get(key, false)) return;
	store.set(key, true);
	const skins = kind === 'mouse' ? MOUSE_SKINS : KB_SKINS;
	const cur = kind === 'mouse' ? mouseColor() : store.get('kbColor', 'light');
	const body = h(`<div class="grid" style="gap:16px"><p class="sub" style="margin:0">${t('Так {0} в программе будет выглядеть как ваша. Поменять можно в «Настройках».', kind === 'mouse' ? t('мышь') : t('клавиатура'))}</p><div class="skin-pick"></div></div>`);
	const pick = $('.skin-pick', body);
	for (const [v, l] of skins) {
		const opt = h(`<button class="skin-opt ${v === cur ? 'sel' : ''}"><div class="skin-prev"></div><span>${l}</span></button>`);
		const prev = $('.skin-prev', opt);
		if (kind === 'mouse') prev.innerHTML = x11Svg({}).replace(`c-${mouseColor()}`, `c-${v}`);
		else prev.innerHTML = `<div class="kbd-case k-${v} mini"><div class="mini-keys">${'<i></i>'.repeat(40)}</div></div>`;
		opt.onclick = () => { store.set(kind === 'mouse' ? 'mouseColor' : 'kbColor', v); close(); rerender(); toast(t('Расцветка: {0}', l.toLowerCase())); };
		pick.appendChild(opt);
	}
	const close = openSheet(kind === 'mouse' ? t('Какого цвета ваша X11?') : t('Какого цвета ваша X68HE?'), body);
}
function x11Svg({ interactive = false, led = '#3ddcff', ledMode = 1 } = {}) {
	const tag = (id, x, y, n) => interactive ? `<g class="tagg" data-b="${id}"><circle class="tagbg" cx="${x}" cy="${y}" r="10"/><text class="tag" x="${x}" y="${y + 4}" text-anchor="middle">${n}</text></g>` : '';
	const ledCls = ledMode === 0 ? 'off' : [2, 4, 6].includes(ledMode) ? 'breath' : [3, 4].includes(ledMode) ? 'neon' : '';
	const id = 'x' + Math.random().toString(36).slice(2, 8);
	return `<svg viewBox="-14 -6 238 410" class="x11 c-${mouseColor()}">
		<defs><linearGradient id="${id}s" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" style="stop-color:var(--s1)"/><stop offset="1" style="stop-color:var(--s2)"/></linearGradient>
		<linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="0.6"><stop offset="0" stop-color="rgba(255,255,255,.38)"/><stop offset=".35" stop-color="rgba(255,255,255,0)"/></linearGradient></defs>
		<ellipse cx="105" cy="398" rx="88" ry="10" class="x11-shadow"/>
		<path d="${X11_SHELL}" class="x11-body" fill="url(#${id}s)"/>
		<path d="${X11_SHELL}" class="x11-gloss" fill="url(#${id}g)"/>
		<path d="${X11_LEFT}" class="x11-btn ${interactive ? 'part' : ''}" data-b="left"/>
		<path d="${X11_RIGHT}" class="x11-btn ${interactive ? 'part' : ''}" data-b="right"/>
		<path d="M10 176C40 182 72 184.5 105 184.5S170 182 200 176" class="x11-seam"/>
		<rect x="87" y="9" width="36" height="86" rx="14" class="x11-housing"/>
		<rect x="95" y="20" width="20" height="62" rx="10" class="x11-wheel ${interactive ? 'part' : ''}" data-b="middle"/>
		${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `<line x1="97" x2="113" y1="${27 + i * 6}" y2="${27 + i * 6}" class="x11-rib"/>`).join('')}
		<rect x="-2" y="138" width="13" height="42" rx="5" class="x11-side ${interactive ? 'part' : ''}" data-b="forward"/>
		<rect x="-2" y="188" width="13" height="42" rx="5" class="x11-side ${interactive ? 'part' : ''}" data-b="back"/>
		<rect x="98" y="191" width="14" height="4" rx="2" class="x11-led ${ledCls}" style="--led:${led}"/>
		${interactive ? `<path d="M105 -2l9 11h-18z" class="part arrow" data-b="wheelUp"/><path d="M105 106l9-11h-18z" class="part arrow" data-b="wheelDown"/>` : ''}
		${tag('left', 52, 128, 1)}${tag('right', 158, 128, 2)}${tag('middle', 140, 52, 3)}${tag('forward', -26, 159, 4)}${tag('back', -26, 209, 5)}${tag('wheelUp', 140, 8, 7)}${tag('wheelDown', 140, 104, 8)}
	</svg>`;
}
function mouseArt() {
	const L = dev.state.light; const m = L?.lightMode ?? 1;
	const led = m === 5 || m === 6 ? hex(stageColor(dev.state.dpi?.getCurrentStage() ?? 1)) : L ? hex(L.rgb) : '#3ddcff';
	return `<div class="mouse-art">${x11Svg({ led, ledMode: m })}</div>`;
}

/* ============================== HOME ============================== */
const RATE_NAMES = { 125: t('Энергосбережение'), 250: t('Офис'), 500: t('Игры'), 1000: t('Киберспорт') };
const LIGHT_MODES = [
	{ v: 0, n: t('Выключена'), d: t('Светодиод не горит'), pv: 'off' }, { v: 1, n: t('Статичный цвет'), d: t('Один цвет постоянно'), pv: 'static' }, { v: 2, n: t('Дыхание'), d: t('Плавно гаснет и загорается'), pv: 'breath' },
	{ v: 3, n: t('Неон'), d: t('Перелив по всем цветам'), pv: 'neon' }, { v: 4, n: t('Цветное дыхание'), d: t('Дыхание со сменой цвета'), pv: 'cbreath' }, { v: 5, n: t('Цвет текущего DPI'), d: t('Горит цветом текущей ступени'), pv: 'dpi' },
	{ v: 6, n: t('Дыхание цветом DPI'), d: t('Дышит цветом текущей ступени'), pv: 'dpibreath' },
];

function batteryRing(size = 170) {
	const b = dev.state.battery; const pct = b?.percent ?? 0; const R = 70; const C = 2 * Math.PI * R;
	return `<div class="ring ${b?.status === 3 ? 'charging' : ''}" style="width:${size}px;height:${size}px"><svg viewBox="0 0 160 160"><g transform="rotate(-90 80 80)">
		<circle class="track" cx="80" cy="80" r="${R}" fill="none" stroke-width="6"/>
		${[30, 22, 15, 10].map((w, i) => `<circle class="glow g${i}" cx="80" cy="80" r="${R}" fill="none" stroke-width="${w}" stroke-dasharray="${C}" stroke-dashoffset="${C}" data-target="${C * (1 - pct / 100)}"/>`).join('')}
		<circle class="bar" cx="80" cy="80" r="${R}" fill="none" stroke-width="6" stroke-dasharray="${C}" stroke-dashoffset="${C}" data-target="${C * (1 - pct / 100)}"/></g></svg>
		<div class="center"><div class="big num">${b ? pct : '—'}<small>${b ? '%' : ''}</small></div><div class="state">${batteryStateText(b)}</div>${b?.status === 3 && dev.state.mode === 'wired' ? `<div class="state-note" title="${t('По кабелю мышь не обновляет процент во время зарядки. Свежее значение придёт после переподключения.')}">${t('на момент подключения')}</div>` : ''}</div></div>`;
}
const batteryStateText = (b) => (!b ? t('ожидаем данные…') : b.status === 3 ? t('заряжается') : b.status === 2 ? t('полностью заряжена') : t('осталось'));
/** Update battery widgets in place, without re-rendering the page. */
function updateBatteryWidgets() {
	const b = dev.state.battery; if (!b) return false;
	const rings = $$('.ring'); if (!rings.length) return false;
	const C = 2 * Math.PI * 70;
	for (const r of rings) {
		r.classList.toggle('charging', b.status === 3);
		$('.big', r).innerHTML = `${b.percent}<small>%</small>`;
		$('.state', r).textContent = batteryStateText(b);
		const wantNote = b.status === 3 && dev.state.mode === 'wired'; let note = $('.state-note', r);
		if (wantNote && !note) { note = h(`<div class="state-note" title="${t('По кабелю мышь не обновляет процент во время зарядки. Свежее значение придёт после переподключения.')}">${t('на момент подключения')}</div>`); $('.center', r).appendChild(note); }
		else if (!wantNote && note) note.remove();
		$$('.bar, .glow', r).forEach((c) => { c.dataset.target = C * (1 - b.percent / 100); c.style.strokeDashoffset = c.dataset.target; });
	}
	return true;
}
const animateRings = (root) => requestAnimationFrame(() => requestAnimationFrame(() => $$('.ring .bar, .ring .glow', root).forEach((c) => (c.style.strokeDashoffset = c.dataset.target))));

RENDER.home = (el) => {
	const s = dev.state; if (!ready()) { el.innerHTML = ''; return; }
	const cur = s.dpi.getCurrentStage(); const n = dev.stageCount();
	// the mouse only reports the active profile: remember each profile's DPI/polling once it has been active
	const cache = store.get('profCache', {});
	if (!s.demo) { cache[s.profile] = { dpis: Array.from({ length: n }, (_, i) => s.dpi.getDpiValue(i + 1)), rate: s.rate }; store.set('profCache', cache); }
	else cache[s.profile] = { dpis: Array.from({ length: n }, (_, i) => s.dpi.getDpiValue(i + 1)), rate: s.rate };
	const profTiles = Array.from({ length: s.profileCount || 5 }, (_, i) => {
		const p = i + 1; const c = cache[p]; const act = p === s.profile;
		return `<div class="prof-tile ${act ? 'active' : ''}">
			<div class="prof-head"><b>${t('Профиль {0}', p)}</b>${act ? `<span class="prof-badge">${t('Активен')}</span>` : ''}</div>
			${c ? `<div class="prof-dpi num">${c.dpis.map((v) => fmtNum(v)).join(' / ')} <small>DPI</small></div><div class="prof-rate num">${c.rate} ${t('Гц')}</div>`
				: `<div class="prof-empty">${t('Откройте профиль, чтобы увидеть его DPI')}</div>`}
			${act ? '' : `<button class="btn sm prof-go" data-prof="${p}">${t('Сделать активным')}</button>`}
		</div>`;
	}).join('');
	el.innerHTML = `
	<div class="page-head"><div><h1>${t('Обзор')}</h1><p>${t('Всё главное о мышке. Настройки сохраняются прямо в память мыши и работают на любом компьютере.')}</p></div></div>
	<div class="stagger grid">
		<div class="hero">
			<div class="glass lit hero-main">${mouseArt()}
				<div class="hero-info">
					<div class="model"><span>Attack Shark</span>X11</div>
					<div class="hint" style="margin-top:8px">PixArt PAW3311 · Beken BK3633</div>
					<div class="chips">
						<span class="chip">${s.mode === 'wired' ? ICON.cable : ICON.wireless}<b>${s.mode === 'wired' ? t('Кабель USB') : t('Ресивер 2.4G')}</b></span>
						<span class="chip">${t('Профиль')} <b>${s.profile}</b></span>
						<span class="chip">${t('Опрос')} <b class="num">${t('{0} Гц', s.rate)}</b></span>
						${s.demo ? t('<span class="chip"><b>Демо-режим</b></span>') : ''}
						${s.mode === 'wireless' ? `<button class="link-btn" data-dongle>${t('Мышь не двигается?')}</button>` : ''}
					</div>
				</div>
			</div>
			<div class="glass lit battery-card">${batteryRing()}<div class="kicker">${t('Батарея')}</div></div>
		</div>
		<div class="grid g3">
			<div class="glass lit stat click" id="statDpi" title="${t('Нажмите, чтобы переключить ступень')}">
				<div class="kicker">${t('DPI · ступень {0} из {1}', cur, n)}</div>
				<div class="v num">${fmtNum(s.dpi.getDpiValue(cur))}</div>
				<div class="stage-dots">${Array.from({ length: n }, (_, i) => `<i class="${i + 1 === cur ? 'on' : ''}" style="--c:${hex(stageColor(i + 1))}"></i>`).join('')}</div>
			</div>
			<div class="glass lit stat click" data-go="sensor"><div class="kicker">${t('Частота опроса')}</div><div class="v num">${s.rate}<small>${t('Гц')}</small></div><div class="hint">${RATE_NAMES[s.rate] ?? ''}</div></div>
			<div class="glass lit stat click" data-go="light"><div class="kicker">${t('Подсветка')}</div><div class="v" style="font-size:22px;padding:4px 0 3px">${LIGHT_MODES.find((m) => m.v === s.light.lightMode)?.n ?? '—'}</div><div class="hint">${t('Яркость {0} из 8', s.light.brightnessLevel)}</div></div>
		</div>
		<div class="glass card"><h3>${t('Профили')}</h3><p class="sub">${t('Мышь хранит до 5 профилей со своими DPI, кнопками и подсветкой')}</p><div class="prof-grid">${profTiles}</div></div>
	</div>`;
	$$('[data-prof]', el).forEach((b) => (b.onclick = async () => { const p = +b.dataset.prof; try { await dev.switchProfile(p); toast(t('Профиль {0} активен', p)); } catch { toast(t('Не удалось переключить профиль'), true); } }));
	$('#statDpi', el).onclick = () => { const next = (cur % n) + 1; dev.setCurrentStage(next); accentFromState(); RENDER.home(el); };
	$$('[data-go]', el).forEach((x) => (x.onclick = () => go(x.dataset.go)));
	animateRings(el);
	$('[data-dongle]', el)?.addEventListener('click', () => dongleTip());
};

/* ============================== DPI ============================== */
const DPI_MAX = 22000;
const snapDpi = (v) => (v <= 10000 ? Math.round(v / 50) * 50 : v <= 12000 ? Math.round(v / 100) * 100 : Math.round(v / 200) * 200);
RENDER.dpi = (el) => {
	const d = dev.state.dpi; if (!ready()) return;
	const n = dev.stageCount(); const cur = d.getCurrentStage();
	el.innerHTML = `<div class="page-head"><div><h1>DPI</h1><p>${t('До шести ступеней чувствительности. Кнопка DPI на мышке переключает их по кругу. У каждой ступени свой цвет индикатора.')}</p></div></div><div class="stagger grid"></div>`;
	const g = $('.grid', el);

	const top = card(`<h3>${t('Количество ступеней')}</h3><p class="sub">${t('Сколько ступеней будет в цикле кнопки DPI')}</p>`);
	top.appendChild(seg([1, 2, 3, 4, 5, 6].map((v) => ({ v, label: String(v) })), n, (v) => { dev.setStageCount(v); RENDER.dpi(el); el.classList.remove('enter'); }, 'accent'));
	g.appendChild(top);

	const list = card(`<h3>${t('Ступени')}</h3><p class="sub">${t('Нажмите на номер, чтобы сделать ступень активной. Значение можно ввести вручную.')}</p><div class="stages"></div>`);
	const box = $('.stages', list);
	for (let i = 1; i <= 6; i++) {
		const c = stageColor(i); const v = d.getDpiValue(i) || 800; const off = i > n;
		const st = h(`<div class="stage ${i === cur ? 'active' : ''} ${off ? 'disabled' : ''}" style="--srgb:${rgbStr(c)}">
			<button class="stage-no">${i}</button><button class="swatch" style="--c:${hex(c)}" title="${t('Цвет ступени')}"></button><div class="slot"></div>
			<input class="numbox" value="${v}" inputmode="numeric"><span class="hint" style="margin:0">DPI</span></div>`);
		const rg = range({ min: 50, max: DPI_MAX, step: 50, value: v, fmt: () => '', onInput: (x) => { num.value = snapDpi(x); }, onChange: (x) => { const y = snapDpi(x); num.value = y; rg.set(y); dev.setDpiValue(i, y); if (i === cur) RENDER_HOME_LATER(); } });
		rg.querySelector('.range-val').remove();
		$('.slot', st).appendChild(rg);
		const num = $('.numbox', st);
		num.addEventListener('change', () => { const y = Math.max(50, Math.min(DPI_MAX, snapDpi(Number(num.value) || 50))); num.value = y; rg.set(y); dev.setDpiValue(i, y); });
		num.addEventListener('keydown', (e) => { if (e.key === 'Enter') num.blur(); });
		$('.stage-no', st).onclick = () => { if (off) return; dev.setCurrentStage(i); accentFromState(); $$('.stage', box).forEach((x, k) => x.classList.toggle('active', k + 1 === i)); };
		$('.swatch', st).onclick = () => pickColor(hex(c), (x) => { dev.setDpiColor(i, fromHex(x)); st.style.setProperty('--srgb', rgbStr(fromHex(x))); $('.swatch', st).style.setProperty('--c', x); if (i === d.getCurrentStage()) setAccent(fromHex(x)); });
		box.appendChild(st);
	}
	g.appendChild(list);

	const ind = card(`<h3>${t('Индикация смены DPI')}</h3><p class="sub">${t('Как светодиод показывает новую ступень после нажатия кнопки DPI')}</p>`);
	ind.appendChild(seg([{ v: DPIChangeIndication.Blinking, label: t('Мигнуть 3 раза') }, { v: DPIChangeIndication.Static, label: t('Гореть 2–3 сек') }, { v: DPIChangeIndication.Disabled, label: t('Не показывать') }], safe(() => d.getDPIChangeIndication(), 2), (v) => dev.setIndicator(v)));
	g.appendChild(ind);
};
const safe = (fn, dflt) => { try { return fn(); } catch { return dflt; } };
let homeTimer; const RENDER_HOME_LATER = () => { clearTimeout(homeTimer); };

/* ============================== SENSOR ============================== */
RENDER.sensor = (el) => {
	const s = dev.state; if (!ready()) return;
	el.innerHTML = `<div class="page-head"><div><h1>${t('Сенсор и отклик')}</h1><p>${t('Частота опроса, поведение сенсора и время срабатывания кнопок.')}</p></div></div><div class="stagger grid"></div>`;
	const g = $('.grid', el);
	const pr = card(`<h3>${t('Частота опроса')}</h3><p class="sub">${t('Как часто мышь сообщает компьютеру о движении. Выше значит быстрее отклик, но больше расход батареи.')}</p>`);
	pr.appendChild(seg([125, 250, 500, 1000].map((v) => ({ v, label: t('{0} Гц', v), sub: RATE_NAMES[v] })), s.rate, (v) => dev.setRate(v), 'full tall accent'));
	g.appendChild(pr);

	const sn = card(`<h3>${t('Сенсор PAW3311')}</h3>`);
	sn.appendChild(row(t('Выпрямление линий (Angle Snapping)'), t('Сглаживает небольшие отклонения при движении по прямой. Удобно для рисования, в шутерах обычно выключают.'), toggle(s.dpi.getAngleSnap(), (v) => dev.setAngleSnap(v))));
	sn.appendChild(row(t('Подавление дрожания (Ripple Control)'), t('Убирает шум курсора на высоких DPI ценой минимальной задержки.'), toggle(s.dpi.getRippleControl(), (v) => dev.setRipple(v))));
	g.appendChild(sn);

	const kr = card(`<h3>${t('Время отклика кнопок')}</h3><p class="sub">${t('Защита от дребезга контактов. Если появились случайные двойные клики, увеличьте значение.')}</p>`);
	kr.appendChild(range({ min: 4, max: 50, step: 2, value: s.light.keyResponse, unit: (' ' + t('мс') + ''), onChange: (v) => dev.setKeyResponse(v) }));
	g.appendChild(kr);

	const ex = card(`<h3>${t('Экспериментально')} <span class="tag-exp">β</span></h3><p class="sub">${t('Эти поля есть в протоколе и в официальной программе, но по данным разбора сенсор PAW3311 их, скорее всего, игнорирует. Проверьте в «Лаборатории», есть ли разница.')}</p>`);
	ex.appendChild(row('Motion Sync', t('Синхронизация данных сенсора с опросом USB'), toggle(s.dpi.getMotionSync(), (v) => dev.setMotionSync(v))));
	ex.appendChild(row(t('Высота отрыва (LOD)'), t('На какой высоте мышь перестаёт отслеживать поверхность'), seg([{ v: 2, label: t('0,7 мм') }, { v: 0, label: t('1 мм') }, { v: 1, label: t('2 мм') }], safe(() => s.dpi.getLiftOffDistance(), 0), (v) => dev.setLod(v))));
	g.appendChild(ex);
};

/* ============================== BUTTONS ============================== */
const CATS = [
	{ id: 'mouse', n: t('Мышь'), items: [
		[FA.LEFT_CLICK, t('Левый клик'), '◧'], [FA.RIGHT_CLICK, t('Правый клик'), '◨'], [FA.MIDDLE_CLICK, t('Средний клик'), '◉'],
		[FA.FORWARD, t('Вперёд'), '→'], [FA.BACKWARD, t('Назад'), '←'], [FA.DOUBLE_CLICK, t('Двойной клик'), '⧉'],
		[FA.FIRE, t('Автоклик (пока зажата)'), '✦'], [FA.SCROLL_UP, t('Прокрутка вверх'), '↑'], [FA.SCROLL_DOWN, t('Прокрутка вниз'), '↓'],
		[FA.DISABLE_BUTTON, t('Отключить кнопку'), '⊘'],
	] },
	{ id: 'dpi', n: 'DPI', items: [
		[FA.DPI_CYCLE, t('DPI по кругу'), '⟳'], [FA.DPI_PLUS, 'DPI +', '+'], [FA.DPI_MINUS, 'DPI −', '−'], [FA.SNIPER_DPI, t('Снайпер (низкий DPI, пока зажата)'), '⌖'],
	] },
	{ id: 'media', n: t('Медиа'), items: [
		[FA.PLAY_PAUSE, t('Пауза / воспроизведение'), '⏯'], [FA.NEXT_TRACK, t('Следующий трек'), '⏭'], [FA.PREVIOUS_TRACK, t('Предыдущий трек'), '⏮'],
		[FA.STOP, t('Стоп'), '⏹'], [FA.VOL_PLUS, t('Громче'), '🔊'], [FA.VOL_MINUS, t('Тише'), '🔉'], [FA.MUTE_UNMUTE, t('Без звука'), '🔇'], [FA.MEDIA_PLAYER, t('Медиаплеер'), '♫'],
	] },
	{ id: 'sys', n: t('Система'), items: [
		[FA.OPEN_START_MENU, t('Меню «Пуск»'), '⊞'], [FA.MY_COMPUTER, t('Этот компьютер'), '🖥'], [FA.CALCULATOR, t('Калькулятор'), '🧮'], [FA.EMAIL, t('Почта'), '✉'],
		[FA.BROWSER_HOME, t('Браузер: домой'), '⌂'], [FA.BROWSER_BACKWARD, t('Браузер: назад'), '‹'], [FA.BROWSER_FORWARD, t('Браузер: вперёд'), '›'],
		[FA.BROWSER_REFRESH, t('Браузер: обновить'), '↻'], [FA.BROWSER_SEARCH, t('Браузер: поиск'), '⌕'], [FA.BROWSER_FAVORITES, t('Браузер: избранное'), '☆'], [FA.BROWSER_STOP, t('Браузер: стоп'), '✕'],
	] },
	{ id: 'device', n: t('Устройство'), items: [
		[FA.PROFILE_CYCLE, t('Профиль по кругу'), '①'], [FA.PROFILE_UP, t('Следующий профиль'), '⇡'], [FA.PROFILE_DOWN, t('Предыдущий профиль'), '⇣'],
		[FA.POLLING_RATE_CYCLE, t('Частота опроса по кругу'), '≋'], [FA.LIGHTING_MODE_CYCLE, t('Режим подсветки по кругу'), '✺'], [FA.LED_TOGGLE, t('Вкл/выкл подсветку'), '◐'],
	] },
	{ id: 'quick', n: t('Быстрые') },
	{ id: 'launch', n: t('Запуск') },
	{ id: 'keys', n: t('Клавиши') },
	{ id: 'macro', n: t('Макрос') },
];
// Windows shortcuts sent by the mouse itself (mods: 1 Ctrl, 2 Shift, 4 Alt, 8 Win; HID usages)
const QUICK = [
	[8, 0x0f, t('Заблокировать ПК'), '🔒'], [8, 0x07, t('Показать рабочий стол'), '▭'], [10, 0x16, t('Скриншот области'), '✂'],
	[4, 0x2b, t('Переключить окно (Alt+Tab)'), '⇆'], [8, 0x2b, t('Все окна (Win+Tab)'), '⊞'], [4, 0x3d, t('Закрыть окно (Alt+F4)'), '✕'],
	[1, 0x06, t('Копировать'), '⧉'], [1, 0x19, t('Вставить'), '📋'], [1, 0x1b, t('Вырезать'), '✂'], [1, 0x1d, t('Отменить'), '↶'], [1, 0x1c, t('Повторить'), '↷'],
	[8, 0x19, t('Буфер обмена (Win+V)'), '📎'], [8, 0x08, t('Проводник'), '📁'], [3, 0x29, t('Диспетчер задач'), '📈'], [9, 0x07, t('Новый рабочий стол'), '▣'],
	[1, 0x17, t('Новая вкладка (Ctrl+T)'), '+'], [1, 0x1a, t('Закрыть вкладку (Ctrl+W)'), '−'], [3, 0x17, t('Вернуть вкладку'), '↺'],
];
const quickName = (m, k) => QUICK.find(([qm, qk]) => qm === m && qk === k)?.[2];
const launchMap = () => store.get('launch', {});
const ACTION_NAMES = Object.fromEntries(CATS.flatMap((c) => c.items ?? []).map(([a, n]) => [a, n]));
const macroBinds = () => store.get('macroBind', {});
function actionLabel(slot, v) {
	const [a, m, k] = v ?? [FA.DISABLE_BUTTON, 0, 0];
	if (a === FA.KEYBOARD) { const q = quickName(m, k); return q ? `<b>${esc(q)}</b>` : `${t('Клавиши:')} <b>${esc(comboLabel(m, k))}</b>`; }
	if (a === FA.LAUNCH_PROGRAM) { const t = launchMap()[`${dev.state.profile}:${slot}`]; return `${t('Запуск:')} <b>${esc(t ? shortTarget(t) : t('не выбрано'))}</b>`; }
	if (a === FA.CUSTOM_MACRO) { const mid = macroBinds()[`${dev.state.profile}:${slot}`]; const mm = store.get('macros', []).find((x) => x.id === mid); return `${t('Макрос:')} <b>${esc(mm?.name ?? '№' + k)}</b>`; }
	if (a === FA.MODE_KEY) return t('<b>Переключение режима связи</b>');
	return `<b>${ACTION_NAMES[a] ?? t('Действие 0x{0}', a.toString(16))}</b>`;
}

let selBtn = 'forward';
RENDER.buttons = (el) => {
	const s = dev.state; if (!ready()) return;
	el.innerHTML = `<div class="page-head"><div><h1>${t('Кнопки')}</h1><p>${t('Назначьте любой кнопке другое действие: медиа, сочетание клавиш, макрос, переключение профиля и многое другое.')}</p></div><button class="btn ghost sm" id="resetBtns">${t('{0}Сбросить', ICON.refresh)}</button></div>
	<div class="btn-layout stagger"><div class="glass lit btn-art"></div><div class="glass btn-list"></div></div>`;
	const art = $('.btn-art', el);
	art.innerHTML = `<div class="x11-wrap">${x11Svg({ interactive: true, led: s.light ? hex(s.light.rgb) : '#3ddcff', ledMode: s.light?.lightMode ?? 1 })}</div>
		<button class="dpi-under part" data-b="dpi"><span class="tagbg2">6</span>${t('Кнопка DPI')} <small>${t('на нижней стороне')}</small></button>`;
	const list = $('.btn-list', el);
	X11_BUTTONS.forEach((b, i) => {
		const r = h(`<div class="btn-row ${b.id === selBtn ? 'sel' : ''}" data-b="${b.id}"><span class="no">${i + 1}</span><span>${b.name}</span><span class="act">${actionLabel(b.slot, s.slots[b.slot])}</span>${ICON.chev}</div>`);
		r.onclick = () => { selectBtn(el, b.id); openActionPicker(b); };
		list.appendChild(r);
	});
	$$('.part, .tagg', art).forEach((p) => { p.onclick = () => { selectBtn(el, p.dataset.b); openActionPicker(X11_BUTTONS.find((x) => x.id === p.dataset.b)); }; p.onmouseenter = () => selectBtn(el, p.dataset.b); });
	selectBtn(el, selBtn);
	$('#resetBtns', el).onclick = async () => { if (await confirmSheet(t('Сбросить кнопки?'), t('Все кнопки текущего профиля вернутся к заводским действиям.'), t('Сбросить'))) { dev.resetButtons(); RENDER.buttons(el); } };
};
function selectBtn(el, id) {
	selBtn = id;
	$$('.part', el).forEach((p) => p.classList.toggle('sel', p.dataset.b === id));
	$$('.btn-row', el).forEach((p) => p.classList.toggle('sel', p.dataset.b === id));
}

function openActionPicker(btn) {
	const cur = dev.state.slots[btn.slot] ?? [FA.DISABLE_BUTTON, 0, 0];
	let cat = cur[0] === FA.KEYBOARD ? (quickName(cur[1], cur[2]) ? 'quick' : 'keys') : cur[0] === FA.LAUNCH_PROGRAM ? 'launch' : cur[0] === FA.CUSTOM_MACRO ? 'macro' : (CATS.find((c) => c.items?.some(([a]) => a === cur[0]))?.id ?? 'mouse');
	const body = h(`<div><div class="cat-tabs"></div><div class="cat-body"></div></div>`);
	const apply = (a, m = 0, k = 0) => {
		if (btn.slot === 1 && a !== FA.LEFT_CLICK && !Object.values(dev.state.slots).some(([x], i) => x === FA.LEFT_CLICK && Number(Object.keys(dev.state.slots)[i]) !== 1)) {
			toast(t('Сначала назначьте левый клик на другую кнопку, иначе мышью нельзя будет нажимать'), true); return;
		}
		dev.setButton(btn.slot, a, m, k); close(); rerender(); toast(`${btn.name}: ${stripTags(actionLabel(btn.slot, [a, m, k]))}`);
	};
	const draw = () => {
		const cb = $('.cat-body', body); cb.innerHTML = '';
		const c = CATS.find((x) => x.id === cat);
		if (c.items) {
			const grid = h('<div class="actions-grid"></div>');
			for (const [a, n, ic] of c.items) {
				const b = h(`<button class="action ${cur[0] === a ? 'sel' : ''}"><span class="ic">${ic}</span><span>${n}</span></button>`);
				b.onclick = () => apply(a); grid.appendChild(b);
			}
			cb.appendChild(grid);
		} else if (cat === 'quick') {
			const grid = h('<div class="actions-grid"></div>');
			for (const [m, k, n, ic] of QUICK) {
				const b = h(`<button class="action ${cur[0] === FA.KEYBOARD && cur[1] === m && cur[2] === k ? 'sel' : ''}"><span class="ic">${ic}</span><span>${n}<br><small class="hint">${esc(comboLabel(m, k))}</small></span></button>`);
				b.onclick = () => apply(FA.KEYBOARD, m, k); grid.appendChild(b);
			}
			cb.appendChild(grid);
			cb.appendChild(h(t('<div class="hint" style="margin-top:12px">Сочетание выполняет сама мышь, поэтому работает даже без запущенной программы.</div>')));
		} else if (cat === 'launch') {
			const key = `${dev.state.profile}:${btn.slot}`;
			let target = launchMap()[key] ?? '';
			const box = h(`<div class="grid" style="gap:12px">
				<div class="note"><span>🚀</span><span>${t('Кнопка запустит программу, файл или сайт. Это делает AttackShark Control Center, поэтому программа должна работать (можно свёрнутой в трей).')}</span></div>
				<div style="display:flex;gap:10px"><input class="textbox" style="flex:1" placeholder="${t('C:\\\\Games\\\\game.exe или https://…')}" value="${esc(target)}"><button class="btn ghost">${t('Обзор…')}</button></div>
				<div><button class="btn primary">${t('Назначить')}</button></div></div>`);
			const inp = $('input', box); const [browse, ok] = $$('button', box);
			browse.onclick = async () => { const p = await invoke('pick_program'); if (p) inp.value = p; };
			ok.onclick = () => {
				const t = inp.value.trim(); if (!t) return toast(t('Укажите программу или ссылку'), true);
				const m = launchMap(); m[key] = t; store.set('launch', m);
				apply(FA.LAUNCH_PROGRAM);
			};
			cb.appendChild(box);
		} else if (cat === 'keys') {
			let mods = cur[0] === FA.KEYBOARD ? cur[1] : 0; let key = cur[0] === FA.KEYBOARD ? cur[2] : 0;
			const cap = h(`<div class="capture" tabindex="0"><div class="hint" style="margin:0">${t('Нажмите сочетание клавиш, например Ctrl + C')}</div><div class="combo"></div><div class="hint" style="margin:0">${t('Можно с Ctrl, Shift, Alt и Win')}</div></div>`);
			const show = () => { $('.combo', cap).innerHTML = key || mods ? comboLabel(mods, key).split(' + ').map((p) => `<span class="kbd">${esc(p)}</span>`).join('') : '<span class="hint">…</span>'; };
			cap.addEventListener('keydown', (e) => {
				e.preventDefault(); e.stopPropagation();
				mods = modsFromEvent(e);
				if (!isModifierCode(e.code)) { const u = codeToUsage(e.code); if (u) key = u; } else key = 0;
				show(); ok.disabled = !key;
			});
			const ok = h(`<button class="btn primary" style="margin-top:14px" ${key ? '' : 'disabled'}>${t('Назначить')}</button>`);
			ok.onclick = () => apply(FA.KEYBOARD, mods, key);
			cb.append(cap, ok); show(); setTimeout(() => cap.focus(), 60);
		} else if (cat === 'macro') {
			const ms = store.get('macros', []);
			if (!ms.length) { cb.appendChild(h(`<div class="empty">${t('Макросов пока нет. Создайте его в разделе «Макросы».')}</div>`)); const b = h(`<button class="btn primary">${t('Перейти к макросам')}</button>`); b.onclick = () => { close(); go('macros'); }; cb.appendChild(h('<div style="display:grid;place-items:center"></div>')).appendChild(b); return; }
			const grid = h('<div class="actions-grid"></div>');
			for (const m of ms) {
				const b = h(`<button class="action"><span class="ic">⌨</span><span>${esc(m.name)}<br><small class="hint">${t('{0} событий', m.actions.length)}</small></span></button>`);
				b.onclick = async () => { close(); await writeMacroTo(m, btn); };
				grid.appendChild(b);
			}
			cb.appendChild(grid);
		}
	};
	$('.cat-tabs', body).appendChild(seg(CATS.map((c) => ({ v: c.id, label: c.n })), cat, (v) => { cat = v; draw(); }, 'full'));
	const close = openSheet(btn.name, body);
	draw();
}
const stripTags = (s) => s.replace(/<[^>]+>/g, '');
const shortTarget = (t) => (/^https?:/.test(t) ? t.replace(/^https?:\/\//, '').replace(/\/$/, '') : t.split(/[\\/]/).pop().replace(/\.(exe|lnk|url)$/i, ''));

async function writeMacroTo(m, btn) {
	try {
		await dev.writeMacro(btn.slot, m);
		const b = macroBinds(); b[`${dev.state.profile}:${btn.slot}`] = m.id; store.set('macroBind', b);
		toast(t('Макрос «{0}» записан на «{1}»', m.name, btn.name)); rerender();
	} catch (e) { toast(('' + t('Не удалось записать макрос:') + ' ') + (e?.message ?? e), true); }
}

/* ============================== MACROS ============================== */
let macroSel = null; let recording = null;
const macroBytes = (m) => m.actions.reduce((s, a) => s + (Math.round(a.delay / 10) > 127 ? 4 : 2), 0);
const evName = (code) => MOUSE_CODE_NAMES[code] ?? usageLabel(code);
RENDER.macros = (el) => {
	const ms = store.get('macros', []);
	if (!macroSel && ms[0]) macroSel = ms[0].id;
	const m = ms.find((x) => x.id === macroSel);
	el.innerHTML = `<div class="page-head"><div><h1>${t('Макросы')}</h1><p>${t('Запишите последовательность нажатий с задержками и повесьте её на любую кнопку мыши. Макрос выполняется самой мышью, программа для этого не нужна.')}</p></div><button class="btn primary sm" id="newMacro">${t('{0}Новый макрос', ICON.plus)}</button></div>
	<div class="macro-layout stagger"><div class="glass macro-list"></div><div class="glass lit card macro-edit"></div></div>`;
	const list = $('.macro-list', el);
	if (!ms.length) list.appendChild(h(t('<div class="empty">Пока пусто</div>')));
	for (const x of ms) {
		const it = h(`<div class="macro-item ${x.id === macroSel ? 'sel' : ''}"><span>${esc(x.name)}</span><small>${x.actions.length}</small></div>`);
		it.onclick = () => { stopRec(); macroSel = x.id; RENDER.macros(el); el.classList.remove('enter'); };
		list.appendChild(it);
	}
	$('#newMacro', el).onclick = () => {
		const id = Date.now().toString(36); ms.push({ id, name: t('Макрос {0}', ms.length + 1), type: MacroType.FIXED_LOOP, loops: 1, actions: [] });
		store.set('macros', ms); macroSel = id; RENDER.macros(el); el.classList.remove('enter');
	};
	const ed = $('.macro-edit', el);
	if (!m) { ed.appendChild(h(t('<div class="empty" style="padding:60px 20px">Создайте макрос, чтобы начать запись</div>'))); return; }
	const save = () => store.set('macros', ms);

	ed.appendChild(h(`<div class="card-row" style="margin-bottom:14px"><input class="textbox" id="mName" maxlength="20" style="flex:1" value="${esc(m.name)}"><button class="icon-btn" id="mDel" title="${t('Удалить')}">${ICON.trash}</button></div>`));
	$('#mName', ed).oninput = (e) => { m.name = e.target.value || t('Макрос'); save(); };
	$('#mDel', ed).onclick = async () => { if (await confirmSheet(t('Удалить макрос?'), t('«{0}» будет удалён из списка. Если он уже записан на кнопку, там он останется до переназначения.', esc(m.name)), t('Удалить'), true)) { ms.splice(ms.indexOf(m), 1); save(); macroSel = null; RENDER.macros(el); } };

	const rec = h(`<div class="card-row" style="border:0;padding:0;margin:0 0 12px"><div><div class="label">${t('Запись')}</div><div class="hint">${t('Нажимайте клавиши или кнопки мыши в поле ниже. Паузы между нажатиями запоминаются.')}</div></div><button class="btn ${recording ? 'primary rec-btn recording' : 'primary rec-btn'}" id="recBtn">${recording ? t('■ Остановить') : t('● Записать')}</button></div>`);
	ed.appendChild(rec);
	const tl = h(`<div class="timeline" tabindex="0"></div>`);
	ed.appendChild(tl);
	const drawTl = () => {
		tl.innerHTML = '';
		if (!m.actions.length) tl.appendChild(h(`<div class="empty">${recording ? t('Нажимайте клавиши…') : t('Событий нет')}</div>`));
		m.actions.forEach((a, i) => {
			const ev = h(`<span class="ev ${a.down ? 'down' : 'up'}"><span class="arrow">${a.down ? '▼' : '▲'}</span>${esc(evName(a.code))}<input class="num" value="${a.delay}" title="${t('Пауза после, мс')}"><button class="x">✕</button></span>`);
			$('input', ev).onchange = (e) => { a.delay = Math.max(10, Math.min(50000, Math.round((Number(e.target.value) || 10) / 10) * 10)); e.target.value = a.delay; save(); bytes(); };
			$('.x', ev).onclick = () => { m.actions.splice(i, 1); save(); drawTl(); bytes(); };
			tl.appendChild(ev);
		});
	};
	const info = h(`<div class="hint" style="margin-top:8px"></div>`); ed.appendChild(info);
	const bytes = () => { const b = macroBytes(m); info.innerHTML = `${t('Память макроса:')} <b class="num" style="color:${b > 100 ? '#ff5d6c' : 'var(--text)'}">${b}</b> ${t('из 100 байт · задержки в мс, шаг 10 мс')}`; };
	drawTl(); bytes();

	$('#recBtn', ed).onclick = () => {
		if (recording) { stopRec(); RENDER.macros(el); el.classList.remove('enter'); return; }
		m.actions = []; save();
		let last = performance.now();
		const push = (down, code) => {
			const now = performance.now();
			if (m.actions.length) m.actions[m.actions.length - 1].delay = Math.max(10, Math.min(50000, Math.round((now - last) / 10) * 10));
			last = now; m.actions.push({ down, code, delay: 20 }); save(); drawTl(); bytes();
		};
		const held = new Set();
		const kd = (e) => { e.preventDefault(); if (e.repeat) return; const u = codeToUsage(e.code); if (!u || held.has(u)) return; held.add(u); push(true, u); };
		const ku = (e) => { e.preventDefault(); const u = codeToUsage(e.code); if (!u || !held.has(u)) return; held.delete(u); push(false, u); };
		const md = (e) => { if (!tl.contains(e.target)) return; e.preventDefault(); const c = MOUSE_CODES[e.button]; if (c) push(true, c); };
		const mu = (e) => { if (!tl.contains(e.target)) return; const c = MOUSE_CODES[e.button]; if (c) push(false, c); };
		const cm = (e) => { if (tl.contains(e.target)) e.preventDefault(); };
		window.addEventListener('keydown', kd, true); window.addEventListener('keyup', ku, true);
		window.addEventListener('mousedown', md, true); window.addEventListener('mouseup', mu, true); window.addEventListener('contextmenu', cm, true);
		recording = () => { ['keydown', 'keyup', 'mousedown', 'mouseup', 'contextmenu'].forEach((t, i) => window.removeEventListener(t, [kd, ku, md, mu, cm][i], true)); };
		const b = $('#recBtn', ed); b.classList.add('recording'); b.textContent = t('■ Остановить'); drawTl(); tl.focus();
	};

	const mode = h(`<div class="card-row"><div><div class="label">${t('Режим повтора')}</div></div></div>`);
	const loops = h(`<input class="numbox" style="width:72px" value="${m.loops}" title="${t('Сколько раз')}">`);
	loops.onchange = () => { m.loops = Math.max(1, Math.min(255, Number(loops.value) || 1)); loops.value = m.loops; save(); };
	const modeSeg = seg([{ v: MacroType.FIXED_LOOP, label: t('N раз') }, { v: MacroType.UNTIL_KEY_PRESS, label: t('До любого нажатия') }, { v: MacroType.WHILE_PRESSED, label: t('Пока кнопка зажата') }], m.type, (v) => { m.type = v; save(); loops.style.visibility = v === MacroType.FIXED_LOOP ? 'visible' : 'hidden'; });
	loops.style.visibility = m.type === MacroType.FIXED_LOOP ? 'visible' : 'hidden';
	const ctl = h('<div style="display:flex;gap:10px;align-items:center"></div>'); ctl.append(modeSeg, loops); mode.appendChild(ctl);
	ed.appendChild(mode);

	const assign = h(`<div class="card-row"><div><div class="label">${t('Назначить на кнопку')}</div><div class="hint">${t('Макрос запишется в память мыши для текущего профиля')}</div></div></div>`);
	const sel = h(`<select class="textbox">${X11_BUTTONS.filter((b) => b.id !== 'left').map((b) => `<option value="${b.id}">${b.name}</option>`).join('')}</select>`);
	sel.value = 'forward';
	const wr = h(`<button class="btn primary">${t('{0}Записать в мышь', ICON.down)}</button>`);
	wr.onclick = async () => {
		if (!m.actions.length) return toast(t('Сначала запишите действия'), true);
		if (macroBytes(m) > 100) return toast(t('Макрос не помещается в память мыши: сократите его'), true);
		if (!dev.state.connected) return toast(t('Мышь не подключена'), true);
		wr.disabled = true; await writeMacroTo(m, X11_BUTTONS.find((b) => b.id === sel.value)); wr.disabled = false;
	};
	const ac = h('<div style="display:flex;gap:10px"></div>'); ac.append(sel, wr); assign.appendChild(ac);
	ed.appendChild(assign);
};
function stopRec() { if (recording) { recording(); recording = null; } }

/* ============================== LIGHT ============================== */
RENDER.light = (el) => {
	const L = dev.state.light; if (!ready()) return;
	const usesColor = [1, 2].includes(L.lightMode);
	el.innerHTML = `<div class="page-head"><div><h1>${t('Подсветка')}</h1><p>${t('Режим, цвет, яркость и скорость эффектов светодиода.')}</p></div></div><div class="stagger grid"></div>`;
	const g = $('.grid', el);
	const mc = card(`<h3>${t('Режим')}</h3><p class="sub">${t('Режимы «по DPI» используют цвета ступеней из раздела DPI')}</p><div class="modes"></div>`);
	const lc = hex(L.rgb);
	for (const m of LIGHT_MODES) {
		const b = h(`<button class="mode ${L.lightMode === m.v ? 'sel' : ''}" style="--lc:${lc}"><span class="pv pv-${m.pv}"></span><span class="nm">${m.n}</span><span class="ds">${m.d}</span></button>`);
		b.onclick = () => { dev.setLightMode(m.v); RENDER.light(el); el.classList.remove('enter'); };
		$('.modes', mc).appendChild(b);
	}
	g.appendChild(mc);

	const cc = card(`<h3>${t('Цвет')}</h3><p class="sub">${usesColor ? t('Для статичного режима и дыхания') : t('В текущем режиме цвет задаётся автоматически')}</p><div class="swatches"></div>`);
	const sw = $('.swatches', cc);
	for (const c of PRESETS) {
		const b = h(`<button class="swatch ${c === lc ? 'sel' : ''}" style="--c:${c}"></button>`);
		b.onclick = () => { dev.setLightColor(fromHex(c)); RENDER.light(el); el.classList.remove('enter'); };
		sw.appendChild(b);
	}
	const cus = h(`<button class="swatch custom" title="${t('Свой цвет')}"></button>`);
	cus.onclick = () => pickColor(lc, (x) => { dev.setLightColor(fromHex(x)); $$('.mode', el).forEach((m) => m.style.setProperty('--lc', x)); });
	sw.appendChild(cus);
	if (!usesColor) cc.style.opacity = 0.55;
	g.appendChild(cc);

	const bc = card(`<h3>${t('Яркость и скорость')}</h3>`);
	bc.appendChild(row(t('Яркость'), '', range({ min: 1, max: 8, value: L.brightnessLevel, fmt: (v) => `${v} / 8`, onChange: (v) => dev.setBrightness(v) })));
	bc.lastElementChild.lastElementChild.style.flex = '0 0 60%';
	bc.appendChild(row(t('Скорость эффекта'), t('Для дыхания, неона и цветного дыхания'), seg([1, 2, 3, 4, 5].map((v) => ({ v, label: [t('Очень медл.'), t('Медленно'), t('Норма'), t('Быстро'), t('Очень быстро')][v - 1] })), L.ledSpeed, (v) => dev.setLedSpeed(v))));
	g.appendChild(bc);
};

/* ============================== POWER ============================== */
const fmtMin = (v) => (v < 1 ? t('30 сек') : Number.isInteger(v) ? t('{0} мин', v) : t('{0},5 мин', Math.floor(v)));
RENDER.power = (el) => {
	const s = dev.state; if (!ready()) return;
	el.innerHTML = `<div class="page-head"><div><h1>${t('Питание')}</h1><p>${t('Батарея и таймеры сна. Короткий сон экономит заряд, мышь просыпается от первого движения.')}</p></div></div><div class="stagger grid"></div>`;
	const g = $('.grid', el);
	const top = h(`<div class="grid g2"></div>`);
	top.appendChild(h(`<div class="glass lit battery-card" style="min-height:250px">${batteryRing(190)}<div class="kicker">${t('Заряд батареи')}</div></div>`));
	const tips = card(`<h3>${t('{0}Как это работает', ICON.bolt.replace('<svg', '<svg style="width:18px;height:18px;fill:none;stroke:#3dffa8;stroke-width:2"'))}</h3><p class="sub" style="margin-top:8px">${t('Заряд приходит от самой мыши, обычно раз в несколько минут. Сразу после подключения мышь иногда показывает 100%, точное значение придёт следом.')}</p><p class="sub">${t('Через кабель или на зарядной станции мышь всегда в режиме зарядки, а процент показывает последнее измерение.')}</p><p class="sub" style="margin:0">${t('Сон и глубокий сон влияют только на работу от батареи.')}</p>`);
	top.appendChild(tips);
	g.appendChild(top);
	const fc = batteryForecast();
	const hc = card(`<h3>${t('История заряда')}</h3><p class="sub">${fc ? `${t('При текущем темпе ({0}% в час) заряда хватит примерно на', fc.rate.toFixed(1))} <b style="color:var(--text)">${fc.left >= 1 ? Math.round(fc.left) + (' ' + t('ч') + '') : Math.round(fc.left * 60) + (' ' + t('мин') + '')}</b>.` : t('Прогноз появится после получаса работы от батареи.')}</p>${batterySpark()}`);
	attachSparkHover(hc);
	g.appendChild(hc);
	const tc = card(`<h3>${t('Таймеры сна')}</h3>`);
	tc.appendChild(row(t('Переход в сон'), t('Через сколько минут бездействия погаснет подсветка и снизится опрос'), range({ min: 0.5, max: 30, step: 0.5, value: s.light.sleepTime, fmt: fmtMin, onChange: (v) => dev.setSleep(v) })));
	tc.appendChild(row(t('Глубокий сон'), t('Через сколько минут мышь почти полностью отключится'), range({ min: 1, max: 60, step: 1, value: s.light.deepSleepTime, fmt: (v) => t('{0} мин', v), onChange: (v) => dev.setDeepSleep(v) })));
	$$('.card-row > .range-row', tc).forEach((r) => (r.style.flex = '0 0 52%'));
	g.appendChild(tc);
	const nc = card(`<h3>${t('Уведомления')}</h3>`);
	nc.appendChild(row(t('Предупреждать о низком заряде'), t('Уведомление Windows при 20%, 10% и 5%'), toggle(store.get('battNotify', true), (v) => store.set('battNotify', v))));
	g.appendChild(nc);
	animateRings(el);
};

/* ============================== SETTINGS ============================== */
let appVersion = '0.1.0';
let updateInfo = null;
function appearanceCard() {
	const L = look();
	const c = card(`<h3>${t('Оформление')}</h3>`);
	c.appendChild(row(t('Стиль'), t('Liquid Glass — стекло и блики, Studio — плотные панели в стиле утилит для девайсов'), seg([
		{ v: 'glass', label: 'Liquid Glass' }, { v: 'studio', label: 'Studio' },
	], L.style, (v) => { setLook({ style: v }); rerenderSettings(); })));
	const acc = h(`<div class="accents"></div>`);
	const mark = (b) => acc.querySelectorAll('.acc').forEach((x) => x.classList.toggle('active', x === b));
	const auto = h(`<button class="acc auto ${L.accent === 'device' ? 'active' : ''}" title="${t('По устройству: цвет DPI мыши или подсветки клавиатуры')}"></button>`);
	auto.onclick = () => { setLook({ accent: 'device' }); if (device === 'kb') setAccent(kb.state.led && !kb.state.led.dazzle ? kb.state.led.rgb : { r: 124, g: 92, b: 255 }); else accentFromState(); mark(auto); };
	acc.appendChild(auto);
	for (const col of ACCENTS) {
		const b = h(`<button class="acc ${L.accent === col ? 'active' : ''}" style="--c:${col}"></button>`);
		b.onclick = () => { setLook({ accent: col }); mark(b); };
		acc.appendChild(b);
	}
	const isCustom = L.accent !== 'device' && !ACCENTS.includes(L.accent);
	const cu = h(`<button class="acc custom ${isCustom ? 'active' : ''}" style="--c:${isCustom ? L.accent : 'transparent'}" title="${t('Свой цвет')}">+</button>`);
	cu.onclick = () => pickColor(isCustom ? L.accent : '#ff6a1a', (x) => { setLook({ accent: x }); cu.style.setProperty('--c', x); mark(cu); });
	acc.appendChild(cu);
	c.appendChild(row(t('Акцентный цвет'), t('Цвет кнопок, выделения и индикаторов'), acc));
	c.appendChild(row(t('Тема'), t('Светлая, тёмная или как в Windows'), seg([
		{ v: 'dark', label: t('Тёмная') }, { v: 'light', label: t('Светлая') }, { v: 'system', label: t('Системная') },
	], L.theme, (v) => setLook({ theme: v }))));
	const pct = (v) => Math.round(v) + '%';
	if (L.style !== 'studio') c.appendChild(row(t('Размытие окна'), t('Glass размывает рабочий стол за окном, «Нет» делает фон окна плотным'), seg([
		{ v: 'acrylic', label: 'Glass' }, { v: 'none', label: t('Нет') },
	], L.effect, (v) => setLook({ effect: v }))));
	if (L.style !== 'studio') c.appendChild(row(t('Затемнение фона'), t('Насколько окно приглушает размытый рабочий стол'), range({ min: 0, max: 95, step: 1, value: L.tint, fmt: pct, edit: true, onInput: (v) => setLook({ tint: v }) })));
	if (L.style !== 'studio') c.appendChild(row(t('Размытие стекла'), t('Насколько сильно карточки размывают фон под собой'), range({ min: 0, max: 200, step: 5, value: L.blur, fmt: pct, edit: true, onInput: (v) => setLook({ blur: v }) })));
	if (L.style !== 'studio') c.appendChild(row(t('Плотность стекла'), t('Меньше — карточки прозрачнее, больше — плотнее'), range({ min: 30, max: 250, step: 5, value: L.glass, fmt: pct, edit: true, onInput: (v) => setLook({ glass: v }) })));
	if (L.style !== 'studio') c.appendChild(row(t('Яркость бликов'), t('Насколько заметны цветные пятна на фоне'), range({ min: 0, max: 150, step: 5, value: L.glow, fmt: pct, edit: true, onInput: (v) => setLook({ glow: v }) })));
	const modes = [['flow', t('Течение')], ['aurora', t('Сияние')], ['pulse', t('Пульс')], ['orbit', t('Орбита')], ['calm', t('Статичный')], ['off', t('Без бликов')]];
	const box = h(`<div class="appearance-modes"></div>`);
	for (const [v, n] of modes) {
		const b = h(`<button class="bgm ${v} ${L.bg === v ? 'active' : ''}"><i class="p1"></i><i class="p2"></i><i class="p3"></i><span>${n}</span></button>`);
		b.onclick = () => { setLook({ bg: v }); box.querySelectorAll('.bgm').forEach((x) => x.classList.toggle('active', x === b)); };
		box.appendChild(b);
	}
	const lbl = h(`<div class="label" style="margin:14px 0 10px">${t('Анимация фона')}</div>`);
	if (L.style !== 'studio') { c.appendChild(lbl); c.appendChild(box); }
	const pals = h(`<div class="palettes"></div>`);
	const palNames = [['auto', t('Как у устройства')], ['ocean', t('Океан')], ['sunset', t('Закат')], ['aurora', t('Северное сияние')], ['neon', t('Неон')], ['mono', t('Графит')]];
	for (const [v, n] of palNames) {
		const cols = PALETTES[v] ?? ['var(--accent)', 'var(--accent-2)', '#ff4fd8'];
		const b = h(`<button class="pal ${L.palette === v ? 'active' : ''}"><span class="dots">${cols.map((c2) => `<i style="background:${c2}"></i>`).join('')}</span>${n}</button>`);
		b.onclick = () => { setLook({ palette: v }); pals.querySelectorAll('.pal').forEach((x) => x.classList.toggle('active', x === b)); };
		pals.appendChild(b);
	}
	if (L.style !== 'studio') { c.appendChild(h(`<div class="label" style="margin:16px 0 10px">${t('Цвет бликов')}</div>`)); c.appendChild(pals); }
	const reset = h(`<button class="btn sm" style="margin-top:14px">${t('Сбросить оформление')}</button>`);
	reset.onclick = () => { store.set('look', {}); applyLook(); rerenderSettings(); };
	c.appendChild(reset);
	return c;
}

/** Redraw the settings page in place, keeping the scroll position (no jump to the top). */
async function rerenderSettings() {
	const pg = $('#page-settings'); const y = pg.scrollTop;
	const tmp = document.createElement('div');
	await RENDER.settings(tmp); // build off-screen, then swap in one go
	tmp.querySelectorAll('.stagger').forEach((x) => x.classList.remove('stagger'));
	pg.replaceChildren(...tmp.childNodes);
	pg.classList.remove('enter');
	pg.scrollTop = y;
}

/** Pick the release-notes section for the UI language (ru, uk, otherwise English) and render it as a list. */
function releaseNotesHtml(body = '') {
	const sections = {};
	for (const part of body.split(/^##\s+/m).slice(1)) { const nl = part.indexOf('\n'); sections[part.slice(0, nl).trim()] = part.slice(nl + 1); }
	const head = { ru: 'Что нового', uk: 'Що нового' }[lang] ?? "What's new";
	const text = sections[head] ?? sections["What's new"];
	const clean = (x) => esc(x.replace(/\*\*|`/g, '').trim());
	if (!text) return body ? `<div class="hint">${clean(body.split('\n')[0].slice(0, 160))}</div>` : '';
	const items = text.split('\n').filter((l) => /^\s*-\s+/.test(l)).map((l) => l.replace(/^\s*-\s+/, '')).slice(0, 8);
	return `<ul class="update-notes">${items.map((i) => `<li>${clean(i)}</li>`).join('')}</ul>`;
}

RENDER.settings = async (el) => {
	el.innerHTML = `<div class="page-head"><div><h1>${t('Настройки')}</h1><p>${t('Поведение программы, обновления и профили.')}</p></div></div><div class="stagger grid"></div>`;
	const g = $('.grid', el);
	const app = card(`<h3>${t('Программа')}</h3>`);
	const auto = await invoke('autostart_get').catch(() => false);
	app.appendChild(row(t('Запускать вместе с Windows'), t('Программа стартует свёрнутой в трей и показывает заряд'), toggle(!!auto, async (v) => { try { await invoke('autostart_set', { enabled: v }); } catch { toast(t('Не удалось изменить автозапуск'), true); } })));
	app.appendChild(row(t('Показывать DPI на экране'), t('Стеклянная плашка поверх игр при смене DPI или профиля кнопкой мыши'), toggle(store.get('osd', true), (v) => store.set('osd', v))));
	app.appendChild(row(t('Сворачивать в трей при закрытии'), t('Крестик скрывает окно. Полностью закрыть можно из меню в трее.'), toggle(store.get('closeToTray', true), (v) => { store.set('closeToTray', v); invoke('set_close_to_tray', { enabled: v }); })));
	g.appendChild(app);

	const lc = card(`<h3>${t('Язык')}${lang === 'en' ? '' : ' · Language'}</h3>`);
	const sel = h(`<select class="textbox" style="min-width:200px">${LANGS.map(([c, n]) => `<option value="${c}" ${c === lang ? 'selected' : ''}>${n}</option>`).join('')}</select>`);
	sel.onchange = () => { setLang(sel.value); location.reload(); };
	lc.appendChild(row(t('Язык интерфейса'), t('Программа перезапустит окно'), sel));
	g.appendChild(lc);

	g.appendChild(appearanceCard());

	const skinCard = card(`<h3>${t('Внешний вид устройств')}</h3><p class="sub">${t('Выберите расцветку, чтобы мышь и клавиатура в программе выглядели как ваши.')}</p>`);
	skinCard.appendChild(row(t('Мышь X11'), '', seg(MOUSE_SKINS.map(([v, l]) => ({ v, label: l })), mouseColor(), (v) => store.set('mouseColor', v))));
	skinCard.appendChild(row(t('Клавиатура X68HE'), '', seg(KB_SKINS.map(([v, l]) => ({ v, label: l })), store.get('kbColor', 'light'), (v) => store.set('kbColor', v))));
	g.appendChild(skinCard);

	const up = card(`<h3>${t('Обновления')}</h3><p class="sub">${t('Новые версии публикуются на GitHub. Программа проверяет их при запуске.')}</p>`);
	const urow = h(`<div class="card-row" style="border:0;padding:0;margin:0"><div><div class="label">${t('Версия')} <span class="num">${appVersion}</span></div><div class="hint" id="updText">${updateInfo ? (updateInfo.newer ? t('Доступна версия {0}', updateInfo.version) : t('У вас последняя версия')) : t('Ещё не проверялось')}</div></div></div>`);
	const chk = h(`<button class="btn ghost sm">${t('{0}Проверить', ICON.refresh)}</button>`);
	chk.onclick = async () => { chk.disabled = true; await checkUpdates(true); chk.disabled = false; rerenderSettings(); };
	urow.appendChild(chk); up.appendChild(urow);
	if (updateInfo?.newer) {
		const box = h(`<div class="update-box"><div style="flex:1"><div class="label">${t('Вышла версия {0}', esc(updateInfo.version))}</div>${releaseNotesHtml(updateInfo.notes)}</div></div>`);
		const dl = h(`<button class="btn primary sm">${ICON.down}${t('Обновить')}</button>`);
		dl.onclick = async () => {
			if (!/\.exe$/i.test(updateInfo.url)) return invoke('open_url', { url: updateInfo.url });
			dl.disabled = true; dl.textContent = t('Скачиваем и устанавливаем…');
			try { await invoke('update_install', { url: updateInfo.url }); }
			catch (e) { toast(t('Не удалось обновить: {0}', tMaybe(String(e))), true); dl.disabled = false; dl.textContent = t('Обновить'); }
		};
		box.appendChild(dl); up.appendChild(box);
	}
	up.appendChild(h(`<div class="note" style="margin-top:14px"><span>🛡️</span><span><b>${t('Прошивка мыши не обновляется.')}</b> ${t('Производитель не публикует прошивки, а принудительный вход в загрузчик может превратить мышь в кирпич, поэтому такие команды в программе заблокированы.')}</span></div>`));
	g.appendChild(up);

	if (dev.state.connected) {
		const pc = card(`<h3>${t('Профили')}</h3><p class="sub">${t('Мышь хранит до 5 профилей со своими DPI, кнопками и подсветкой')}</p>`);
		pc.appendChild(row(t('Профилей в цикле'), t('Сколько профилей перебирает действие «Профиль по кругу»'), seg([1, 2, 3, 4, 5].map((v) => ({ v, label: String(v) })), dev.state.profileCount, async (v) => { dev.state.profileCount = v; try { await dev.switchProfile(dev.state.profile); } catch { toast(t('Не удалось сохранить'), true); } })));
		const rb = h(`<button class="btn danger sm">${t('Сбросить профиль {0}', dev.state.profile)}</button>`);
		rb.onclick = async () => { if (await confirmSheet(t('Сбросить профиль {0}?', dev.state.profile), t('DPI, частота опроса, кнопки и подсветка этого профиля вернутся к заводским значениям.'), t('Сбросить'), true)) { await dev.resetProfile(); toast(t('Профиль сброшен')); } };
		pc.appendChild(row(t('Заводские настройки'), t('Только для текущего профиля'), rb));
		const io = h('<div style="display:flex;gap:8px"></div>');
		const exp = h(`<button class="btn ghost sm">${t('{0}Экспорт', ICON.down)}</button>`); const imp = h(`<button class="btn ghost sm">${t('Импорт…')}</button>`);
		exp.onclick = async () => {
			const data = JSON.stringify(dev.exportProfile(), null, 2);
			if (!isTauri) return toast(t('Экспорт доступен в установленной программе'), true);
			try { if (await invoke('export_file', { name: t('X11-профиль-{0}.json', dev.state.profile), content: data })) toast(t('Профиль сохранён в файл')); } catch (e) { toast(('' + t('Не удалось сохранить:') + ' ') + e, true); }
		};
		imp.onclick = async () => {
			try {
				const txt = await invoke('import_file'); if (!txt) return;
				await dev.importProfile(JSON.parse(txt)); toast(t('Профиль загружен в слот {0}', dev.state.profile)); rerender();
			} catch (e) { toast(('' + t('Не удалось загрузить:') + ' ') + (e?.message ?? e), true); }
		};
		io.append(exp, imp);
		pc.appendChild(row(t('Файл профиля'), t('Сохранить текущий профиль в файл или загрузить из файла'), io));
		const dg = card(`<h3>${t('Диагностика')}</h3>`);
		const vb = h(`<button class="btn ghost sm">${t('Прочитать')}</button>`); const vo = h(`<span class="hint num" style="margin:0"></span>`);
		vb.onclick = async () => { vo.textContent = '…'; try { vo.textContent = await dev.readVersionRaw(); } catch (e) { vo.textContent = t('нет ответа'); } };
		const vw = h('<div style="display:flex;gap:12px;align-items:center"></div>'); vw.append(vo, vb);
		dg.appendChild(row(t('Версия прошивки (сырые байты)'), t('Отчёт 0x0B, формат ещё не расшифрован. Только чтение, мыши это не вредит.'), vw));
		g.appendChild(pc);
		g.appendChild(dg);
	}

	const ab = card(`<div class="about"><img src="assets/logo.png" alt=""><div><div class="t">AttackShark Control Center</div><div class="hint">${t('Конфигуратор для мыши Attack Shark X11 и клавиатуры Attack Shark X68HE.')}</div><div class="author">${t('Создал {0}', `<span class="link author-link" data-url="https://github.com/sergvo1kov" title="github.com/sergvo1kov"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.38-5.26 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5z"/></svg>${t('Сергей Волков')}</span>`)}</div></div></div>
		<div class="hint" style="margin-top:16px;line-height:1.7">${t('Протокол мыши основан на проекте')} <span class="link" data-url="https://github.com/HarukaYamamoto0/attack-shark-x11-driver">attack-shark-x11-driver</span> ${t('(MIT). Шрифт Inter (SIL OFL 1.1).')}<br>${t('Исходный код:')} <span class="link" data-url="https://github.com/${REPO}">github.com/${REPO}</span></div>`);
	$$('.link', ab).forEach((l) => (l.onclick = () => invoke('open_url', { url: l.dataset.url })));
	g.appendChild(ab);
	if (dev.state.demo) {
		const ex = h(`<button class="btn ghost sm" style="justify-self:start">${t('Выйти из демо-режима')}</button>`);
		ex.onclick = async () => { await dev.disconnect(); };
		g.appendChild(ex);
	}
};

const semver = (v) => String(v).replace(/^v/, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
const newerThan = (a, b) => { const x = semver(a); const y = semver(b); for (let i = 0; i < 3; i++) { if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); } return false; };
async function checkUpdates(manual = false) {
	try {
		const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
		if (r.status === 404) { updateInfo = { newer: false }; if (manual) toast(t('Релизов пока нет')); return; }
		const j = await r.json();
		const asset = j.assets?.find((a) => /setup\.exe$/i.test(a.name)) ?? j.assets?.find((a) => /\.exe$/i.test(a.name));
		updateInfo = { version: j.tag_name.replace(/^v/, ''), newer: newerThan(j.tag_name, appVersion), url: asset?.browser_download_url ?? j.html_url, notes: j.body ?? '' };
		$('#updBadge').hidden = !updateInfo.newer;
		if (manual) toast(updateInfo.newer ? t('Доступна версия {0}', updateInfo.version) : t('У вас последняя версия'));
	} catch { if (manual) toast(t('Не удалось проверить обновления'), true); }
}


/* ============================== GAMES (auto profiles) ============================== */
const OWN_EXE = /attackshark[-_ ]?control/i;
const rules = () => store.get('rules', { enabled: false, fallback: 0, list: [] });
let recentApps = store.get('recentApps', []);
let currentApp = '';
RENDER.games = (el) => {
	const R = rules();
	const save = () => store.set('rules', R);
	el.innerHTML = `<div class="page-head"><div><h1>${t('Игры')}</h1><p>${t('Автоматически включайте нужный профиль, когда запускается игра или программа. Работает, пока AttackShark Control Center открыт или свёрнут в трей.')}</p></div></div><div class="stagger grid"></div>`;
	const g = $('.grid', el);
	const top = card(`<h3>${t('Автопрофили')}</h3>`);
	top.appendChild(row(t('Переключать профиль по активному окну'), currentApp ? `${t('Сейчас активно:')} <b class="num">${esc(currentApp)}</b>` : t('Окно отслеживается в фоне'), toggle(R.enabled, (v) => { R.enabled = v; save(); applyRules(true); })));
	top.appendChild(row(t('Профиль для остальных программ'), t('Включается, когда активно окно без правила'), seg([{ v: 0, label: t('Не менять') }, ...[1, 2, 3, 4, 5].map((v) => ({ v, label: String(v) }))], R.fallback, (v) => { R.fallback = v; save(); })));
	g.appendChild(top);

	const list = card(`<h3>${t('Правила')}</h3><p class="sub">${t('Программа: профиль мыши и клавиатуры. Названия берутся из недавно активных окон, или впишите имя .exe вручную.')}</p><div class="rules grid" style="gap:8px"></div>`);
	const box = $('.rules', list);
	const draw = () => {
		box.innerHTML = '';
		if (!R.list.length) box.appendChild(h(t('<div class="empty">Правил пока нет</div>')));
		R.list.forEach((r, i) => {
			const rowEl = h(`<div class="btn-row" style="grid-template-columns:30px 1fr auto 34px;cursor:default"><span class="no">${i + 1}</span><span class="num">${esc(r.exe)}</span><span></span><button class="icon-btn">${ICON.trash}</button></div>`);
			const ctl = h(t('<div style="display:flex;gap:10px;align-items:center"><span class="hint" style="margin:0">Мышь</span></div>'));
			ctl.appendChild(seg([1, 2, 3, 4, 5].map((v) => ({ v, label: String(v) })), r.profile, (v) => { r.profile = v; save(); applyRules(true); }, 'accent'));
			ctl.appendChild(h(t('<span class="hint" style="margin:0 0 0 6px">Клава</span>')));
			ctl.appendChild(seg([{ v: -1, label: '—' }, ...[0, 1, 2, 3].map((v) => ({ v, label: String(v + 1) }))], r.kbProfile ?? -1, (v) => { r.kbProfile = v; save(); applyRules(true); }));
			rowEl.children[2].appendChild(ctl);
			rowEl.lastElementChild.onclick = () => { R.list.splice(i, 1); save(); draw(); };
			box.appendChild(rowEl);
		});
	};
	draw();
	const add = h(`<div class="card-row"><div style="display:flex;gap:10px;flex:1"><input class="textbox" list="recentApps" placeholder="game.exe" style="flex:1"><datalist id="recentApps">${recentApps.map((a) => `<option value="${esc(a)}">`).join('')}</datalist></div></div>`);
	const addBtn = h(`<button class="btn primary sm">${t('{0}Добавить', ICON.plus)}</button>`);
	addBtn.onclick = () => {
		const v = $('input', add).value.trim(); if (!v) return;
		const exe = /\.exe$/i.test(v) ? v : v + '.exe';
		if (R.list.some((r) => r.exe.toLowerCase() === exe.toLowerCase())) return toast(t('Такое правило уже есть'), true);
		R.list.push({ exe, profile: dev.state.profile || 1, kbProfile: -1 }); save(); $('input', add).value = ''; draw();
	};
	add.appendChild(addBtn); list.appendChild(add);
	if (recentApps.length) {
		const chips = h('<div class="chips" style="margin-top:12px"></div>');
		recentApps.slice(0, 10).forEach((a) => { const c = h(`<button class="chip">${esc(a)}</button>`); c.onclick = () => { $('input', add).value = a; }; chips.appendChild(c); });
		list.appendChild(chips);
	}
	g.appendChild(list);
};

async function applyRules(force = false) {
	const R = rules();
	if (!R.enabled || !currentApp) return;
	if (!dev.state.connected || dev.state.demo) { const rule = R.list.find((r) => r.exe.toLowerCase() === currentApp.toLowerCase()); if (rule && (rule.kbProfile ?? -1) >= 0 && kb.state.connected && !kb.state.demo && kb.state.profile !== rule.kbProfile) { try { await kb.setProfile(rule.kbProfile); } catch {} } return; }
	const rule = R.list.find((r) => r.exe.toLowerCase() === currentApp.toLowerCase());
	if (rule && (rule.kbProfile ?? -1) >= 0 && kb.state.connected && !kb.state.demo && kb.state.profile !== rule.kbProfile) { try { await kb.setProfile(rule.kbProfile); } catch {} }
	const target = rule ? rule.profile : R.fallback;
	if (!target || target === dev.state.profile) return;
	try {
		await dev.switchProfile(target);
		showOsd({ kind: 'profile', profile: target, text: rule ? currentApp.replace(/\.exe$/i, '') : t('Профиль по умолчанию'), color: stageColor(dev.state.dpi?.getCurrentStage() ?? 1) });
	} catch { if (force) toast(t('Не удалось переключить профиль'), true); }
}

if (isTauri) {
	T.event.listen('foreground-app', (e) => {
		const exe = String(e.payload);
		if (OWN_EXE.test(exe)) return;
		currentApp = exe;
		if (!/^(explorer|SearchHost|ShellExperienceHost|StartMenuExperienceHost|LockApp)\.exe$/i.test(exe)) {
			recentApps = [exe, ...recentApps.filter((a) => a !== exe)].slice(0, 20); store.set('recentApps', recentApps);
		}
		applyRules();
	});
}

/* ============================== OSD ============================== */
function showOsd(payload) {
	if (!store.get('osd', true)) return;
	invoke('osd_show', { payload });
}

/* ============================== LAB ============================== */
RENDER.lab = (el) => {
	el.innerHTML = `<div class="page-head"><div><h1>${t('Лаборатория')}</h1><p>${t('Проверьте мышь: реальную частоту опроса, точность DPI, дребезг кнопок и скорость кликов.')}</p></div></div>
	<div class="stagger grid g2">
		<div class="glass lit card" id="labRate"><h3>${t('Частота опроса')}</h3><p class="sub">${t('Нажмите «Старт» и быстро водите мышью кругами. Esc для выхода.')}</p>
			<div class="lab-big num" id="rateNow">—</div><div class="hint" id="rateMax">${t('Максимум: —')}</div>
			<div style="margin-top:14px"><button class="btn primary sm" id="rateBtn">${t('Старт')}</button></div></div>
		<div class="glass lit card" id="labDpi"><h3>${t('Проверка DPI')}</h3><p class="sub">${t('Положите линейку, нажмите «Старт» и проведите мышь ровно на выбранное расстояние вправо, затем кликните.')}</p>
			<div id="dpiDist"></div><div class="lab-big num" id="dpiNow" style="margin-top:10px">—</div><div class="hint" id="dpiCmp">${t('Текущая ступень: —')}</div>
			<div style="margin-top:14px"><button class="btn primary sm" id="dpiBtn">${t('Старт')}</button></div></div>
		<div class="glass lit card"><h3>${t('Дребезг кнопок')}</h3><p class="sub">${t('Кликайте в поле ниже любыми кнопками. Слишком быстрые повторные нажатия (меньше 60 мс) похожи на изношенный свитч.')}</p>
			<div class="clickpad" id="chatterPad">${t('Кликайте здесь')}</div><div class="hint" id="chatterOut" style="margin-top:10px">${t('Нажатий: 0')}</div></div>
		<div class="glass lit card"><h3>${t('Скорость кликов')}</h3><p class="sub">${t('Кликайте левой кнопкой 10 секунд.')}</p>
			<div class="clickpad" id="cpsPad">${t('Начать')}</div><div class="lab-big num" id="cpsOut" style="margin-top:10px">— <small>CPS</small></div></div>
	</div>
	<div class="note" style="margin-top:14px"><span>ℹ️</span><span>${t('Частота и DPI меряются по «сырым» данным мыши через захват указателя. Если Windows не отдаёт сырые данные, на результат влияет скорость указателя в настройках Windows (нейтральная: 10 из 20, без «Повышенной точности»).')}</span></div>`;

	const cur = ready() ? dev.state.dpi.getDpiValue(dev.state.dpi.getCurrentStage()) : null;
	$('#dpiCmp', el).textContent = cur ? t('Текущая ступень: {0} DPI', fmtNum(cur)) : t('Мышь не подключена: сравнить не с чем');
	let distCm = 10;
	$('#dpiDist', el).appendChild(seg([5, 10, 20].map((v) => ({ v, label: t('{0} см', v) })), distCm, (v) => (distCm = v)));

	const lock = async (target) => { try { await target.requestPointerLock({ unadjustedMovement: true }); return 'raw'; } catch { try { await target.requestPointerLock(); return 'os'; } catch { return null; } } };

	// polling rate
	let rateRun = null;
	$('#rateBtn', el).onclick = async () => {
		const box = $('#labRate', el); if (rateRun) return;
		const mode = await lock(box); if (!mode) return toast(t('Не удалось захватить указатель'), true);
		let n = 0; let max = 0; let t0 = performance.now();
		const evName = 'onpointerrawupdate' in window ? 'pointerrawupdate' : 'pointermove';
		const onMove = (e) => { if (e.movementX || e.movementY) n++; };
		const tick = setInterval(() => {
			const now = performance.now(); const hz = Math.round((n * 1000) / (now - t0)); n = 0; t0 = now;
			if (hz > 0) { max = Math.max(max, hz); $('#rateNow', el).innerHTML = `${hz} <small>${t('Гц')}</small>`; $('#rateMax', el).textContent = t('Максимум: {0} Гц · установлено {1} Гц', max, dev.state.rate ?? '—'); }
		}, 500);
		document.addEventListener(evName, onMove);
		rateRun = () => { clearInterval(tick); document.removeEventListener(evName, onMove); rateRun = null; };
		const unlock = () => { if (!document.pointerLockElement) { rateRun?.(); document.removeEventListener('pointerlockchange', unlock); } };
		document.addEventListener('pointerlockchange', unlock);
	};

	// DPI check
	$('#dpiBtn', el).onclick = async () => {
		const box = $('#labDpi', el);
		const mode = await lock(box); if (!mode) return toast(t('Не удалось захватить указатель'), true);
		let sum = 0; $('#dpiNow', el).innerHTML = `0 <small>${t('отсчётов')}</small>`;
		const onMove = (e) => { sum += e.movementX; $('#dpiNow', el).innerHTML = `${Math.abs(sum)} <small>${t('отсчётов')}</small>`; };
		const done = () => {
			document.removeEventListener('pointermove', onMove); document.removeEventListener('mousedown', done, true); document.exitPointerLock();
			const dpi = Math.round(Math.abs(sum) / (distCm / 2.54));
			$('#dpiNow', el).innerHTML = `${fmtNum(dpi)} <small>DPI</small>`;
			if (cur) { const dev_ = ((dpi - cur) / cur) * 100; $('#dpiCmp', el).textContent = t('Ступень {0} DPI · отклонение {1}{2}%{3}', fmtNum(cur), dev_ > 0 ? '+' : '', dev_.toFixed(1), mode === 'os' ? (' ' + t('(без сырых данных)') + '') : ''); }
		};
		document.addEventListener('pointermove', onMove);
		setTimeout(() => document.addEventListener('mousedown', done, true), 50);
	};

	// chatter
	const pad = $('#chatterPad', el); const last = {}; let total = 0; const bad = {};
	const names = { 0: t('Левая'), 1: t('Колесо'), 2: t('Правая'), 3: t('Назад'), 4: t('Вперёд') };
	pad.addEventListener('contextmenu', (e) => e.preventDefault());
	pad.addEventListener('mousedown', (e) => {
		e.preventDefault(); total++; const now = performance.now();
		if (last[e.button] && now - last[e.button] < 60) { bad[e.button] = (bad[e.button] ?? 0) + 1; pad.classList.remove('flash'); void pad.offsetWidth; pad.classList.add('flash'); }
		last[e.button] = now;
		const b = Object.entries(bad).map(([k, v]) => `${names[k] ?? k}: ${v}`).join(', ');
		$('#chatterOut', el).innerHTML = t('Нажатий: {0} · {1}', total, b ? `<b style="color:#ff8a95">${t('подозрительных: {0}', b)}</b>` : t('дребезга нет ✓'));
	});

	// CPS
	const cps = $('#cpsPad', el); let clicks = 0; let running = false;
	cps.addEventListener('mousedown', (e) => {
		if (e.button !== 0) return;
		if (!running) {
			running = true; clicks = 0; const t0 = performance.now();
			const iv = setInterval(() => {
				const t = (performance.now() - t0) / 1000; cps.textContent = t('{0} с', Math.max(0, 10 - t).toFixed(1));
				$('#cpsOut', el).innerHTML = `${(clicks / Math.max(t, 0.5)).toFixed(1)} <small>CPS</small>`;
				if (t >= 10) { clearInterval(iv); running = false; cps.textContent = t('Ещё раз'); $('#cpsOut', el).innerHTML = `${(clicks / 10).toFixed(1)} <small>${t('CPS · {0} кликов', clicks)}</small>`; }
			}, 50);
		}
		clicks++;
	});
};

/* ============================== battery ============================== */
function recordBattery(b) {
	const hist = store.get('battHist', []);
	const lastE = hist[hist.length - 1];
	if (!lastE || lastE.p !== b.percent || lastE.s !== b.status) { hist.push({ t: Date.now(), p: b.percent, s: b.status }); store.set('battHist', hist.slice(-600)); }
	// low battery notifications, once per discharge
	const n = store.get('battNotified', 100);
	if (b.status === 1 && store.get('battNotify', true)) {
		for (const th of [20, 10, 5]) if (b.percent <= th && n > th) {
			invoke('notify', { title: t('Мышь X11: осталось {0}%', b.percent), body: th <= 5 ? t('Пора на зарядку, мышь скоро выключится.') : t('Поставьте мышь на док-станцию, когда будет удобно.') });
			store.set('battNotified', th); break;
		}
	} else if (b.status !== 1) store.set('battNotified', 100);
}
function batteryForecast() {
	const hist = store.get('battHist', []); if (hist.length < 2) return null;
	// last continuous discharge segment
	let i = hist.length - 1; if (hist[i].s !== 1) return null;
	while (i > 0 && hist[i - 1].s === 1 && hist[i - 1].p >= hist[i].p && hist[i].t - hist[i - 1].t < 6 * 3600e3) i--;
	const a = hist[i]; const b = hist[hist.length - 1];
	const hours = (b.t - a.t) / 3600e3; const drop = a.p - b.p;
	if (hours < 0.5 || drop < 3) return null;
	return { left: b.p / (drop / hours), rate: drop / hours };
}
/** Hover over the charge history: show the level and time at that point of the timeline. */
function attachSparkHover(root) {
	const box = $('[data-spark]', root); if (!box) return;
	const hist = store.get('battHist', []).filter((x) => x.t > Date.now() - 48 * 3600e3);
	if (hist.length < 2) return;
	const t0 = hist[0].t; const t1 = Date.now();
	const line = $('.spark-line', box), dot = $('.spark-dot', box), tip = $('.spark-tip', box);
	const fmt = new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit' });
	const fmtDay = new Intl.DateTimeFormat(locale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' });
	const move = (e) => {
		const r = box.getBoundingClientRect(); const fx = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
		const at = t0 + fx * (t1 - t0);
		let pt = hist[0]; for (const h of hist) { if (h.t <= at) pt = h; else break; } // level in effect at that moment
		const x = fx * r.width; const y = 90 - (pt.p / 100) * 90;
		line.style.transform = `translateX(${x}px)`; dot.style.transform = `translate(${x}px, ${y}px)`;
		const when = new Date(at).toDateString() === new Date().toDateString() ? fmt.format(at) : fmtDay.format(at);
		tip.innerHTML = `<b>${pt.p}%</b> · ${when}`;
		const tw = tip.offsetWidth; const th = tip.offsetHeight; const ty = y - th - 12 < 0 ? y + 14 : y - th - 12; // above the dot, or below near the top
		tip.style.transform = `translate(${Math.min(r.width - tw, Math.max(0, x - tw / 2))}px, ${ty}px)`;
		box.classList.add('hover');
	};
	box.addEventListener('pointermove', move);
	box.addEventListener('pointerleave', () => box.classList.remove('hover'));
}

function batterySpark() {
	const hist = store.get('battHist', []).filter((x) => x.t > Date.now() - 48 * 3600e3);
	if (hist.length < 2) return t('<div class="hint">График появится, когда накопятся данные о заряде.</div>');
	const t0 = hist[0].t; const t1 = Date.now(); const W = 520; const H = 90;
	const pts = hist.map((x) => `${(((x.t - t0) / (t1 - t0)) * W).toFixed(1)},${(H - (x.p / 100) * H).toFixed(1)}`);
	pts.push(`${W},${(H - (hist[hist.length - 1].p / 100) * H).toFixed(1)}`);
	return `<div class="spark" data-spark><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" style="width:100%;height:90px;overflow:visible">
		<polyline points="0,${H} ${pts.join(' ')} ${W},${H}" fill="url(#battFill)" stroke="none"/>
		<polyline points="${pts.join(' ')}" fill="none" stroke="#3dffa8" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>
		<i class="spark-line"></i><i class="spark-dot"></i><div class="spark-tip"></div></div>
		<div class="hint" style="display:flex;justify-content:space-between"><span>${t('48 ч назад')}</span><span>${t('сейчас')}</span></div>`;
}

/* ============================== device events ============================== */
const sync = { pending: 0, kbPending: 0, err: false };
function updateSync() {
	const el = $('#syncState'); const busy = sync.pending > 0 || dev.state.busy || sync.kbPending > 0 || kb.state.busy;
	el.classList.toggle('busy', busy); el.classList.toggle('err', sync.err && !busy);
	const connNow = device === 'kb' ? kb.state.connected : dev.state.connected;
	$('#syncText').textContent = !connNow ? (device === 'kb' ? t('Нет связи с клавиатурой') : t('Нет связи с мышью')) : busy ? t('Сохраняем в мышь…') : sync.err ? t('Ошибка сохранения') : t('Всё сохранено');
}
dev.addEventListener('pending', (e) => { sync.pending = e.detail; updateSync(); });
dev.addEventListener('busy', updateSync);
dev.addEventListener('saved', () => { sync.err = false; updateSync(); });
dev.addEventListener('failed', (e) => { sync.err = true; updateSync(); toast(t('Не удалось сохранить: {0}', e.detail.error?.message ?? t('мышь не ответила')), true); });
dev.addEventListener('dpi-cycle', (e) => {
	const d = e.detail; if (device === 'mouse') accentFromState();
	if (store.get('kbFollowMouse', false) && kb.state.connected && kb.state.led) kb.setLight({ rgb: d.color, dazzle: false });
	showOsd({ kind: 'dpi', dpi: d.dpi, stage: d.stage, count: d.count, color: d.color });
	if (page === 'home' || page === 'dpi') { const sc = $('#page-' + page).scrollTop; rerender(); $('#page-' + page).scrollTop = sc; }
});
dev.addEventListener('profile-osd', (e) => showOsd({ kind: 'profile', profile: e.detail.profile, text: t('Переключено кнопкой мыши') }));
dev.addEventListener('launch', (e) => {
	if (!e.detail.pressed) return;
	const t = launchMap()[`${dev.state.profile}:${e.detail.slot}`];
	if (t) invoke('launch', { target: t }).catch((er) => toast(('' + t('Не удалось запустить:') + ' ') + er, true));
});
dev.addEventListener('battery', () => {
	renderSwitch();
	updatePill();
	const b = dev.state.battery;
	if (!dev.state.demo) recordBattery(b);
	invoke('set_tray_tooltip', { text: `AttackShark Control Center\nX11: ${b.percent}%${b.status === 3 ? (' ' + t('(заряжается)') + '') : ''}` });
	if ((page === 'home' || page === 'power') && !updateBatteryWidgets()) rerender();
});
dev.addEventListener('state', () => { if (device === 'mouse') accentFromState(); renderProfiles(); if (!page.startsWith('kb-')) rerender(); });
dev.addEventListener('connection', () => {
	const s = dev.state;
	updatePill(); renderProfiles(); updateSync(); renderSwitch(); updateOffline();
	if (s.connected && !s.demo) setTimeout(firstMouseConnect, 800);
	if (!s.connected) { invoke('set_tray_tooltip', { text: t('AttackShark Control Center: мышь не подключена') }); startScan(); }
});
kb.addEventListener('connection', () => {
	updatePill(); renderSwitch(); renderProfiles(); updateOffline(); updateSync();
	if (kb.state.connected) { if (page.startsWith('kb-')) rerender(); if (!kb.state.demo) setTimeout(() => askSkin('kb'), 1200); } else startKbScan();
});
kb.addEventListener('pending', (e) => { sync.kbPending = e.detail; updateSync(); });
kb.addEventListener('busy', updateSync);
kb.addEventListener('saved', () => { sync.err = false; updateSync(); });
kb.addEventListener('failed', (e) => { sync.err = true; updateSync(); toast(t('Клавиатура: не удалось сохранить ({0})', e.detail.error?.message ?? t('нет ответа')), true); });
kb.addEventListener('state', () => { renderProfiles(); });
let kbScanning = false;
async function startKbScan() {
	if (kbScanning || !isTauri) return;
	kbScanning = true;
	while (!kb.state.connected && kbScanning) {
		if (kbCtx.isFlashing?.()) { await new Promise((r) => setTimeout(r, 1000)); continue; }
		const inBoot = await invoke('kb_boot_scan').catch(() => false);
		$('#recoverBtn').hidden = !inBoot;
		if (inBoot && device === 'kb') { $('#offlineTitle').textContent = t('Клавиатура в режиме загрузчика'); $('#offlineText').textContent = t('Похоже, прошивка была прервана. Нажмите «Восстановить», чтобы прошить клавиатуру заново.'); }
		if (!inBoot && await kb.scan()) {
			try { await kb.connect(); toast(t('Клавиатура подключена')); break; } catch (e) { console.warn(e); }
		}
		await new Promise((r) => setTimeout(r, 2000));
	}
	kbScanning = false;
}

/* ============================== connection loop ============================== */
let scanning = false;
async function startScan() {
	if (scanning || !isTauri) return;
	scanning = true;
	$('#offlineTitle').textContent = t('Ищем мышь…');
	while (!dev.state.connected && scanning) {
		const found = await dev.scan();
		if (found) {
			try { $('#offlineTitle').textContent = t('Подключаемся…'); await dev.connect(); toast(t('Мышь подключена')); break; }
			catch (e) { $('#offlineTitle').textContent = t('Мышь найдена, но не отвечает'); $('#offlineText').textContent = String(e?.message ?? e); }
		}
		await new Promise((r) => setTimeout(r, 1500));
	}
	scanning = false;
}
$('#retryBtn').onclick = () => { if (device === 'kb') { kbScanning = false; setTimeout(startKbScan, 50); } else { scanning = false; setTimeout(startScan, 50); } if (!isTauri) toast(t('В браузере доступен только демо-режим')); };
$('#demoBtn').onclick = async () => {
	if (device === 'kb') { kbScanning = false; await kb.connect({ demo: true }); rerender(); }
	else { scanning = false; await dev.connect({ demo: true }); }
	toast(t('Демо-режим: настройки никуда не отправляются'));
};

/* ============================== boot ============================== */
const kbCtx = {};
kbApi = initKeyboard(Object.assign(kbCtx, { $, $$, h, esc, seg, toggle, range, card, row, toast, openSheet, confirmSheet, store, RENDER, rerender, go, setAccent, PRESETS, hex, fromHex, ICON, device: () => device, page: () => page }));
kbCtx.afterFlash = () => setTimeout(startKbScan, 2500);
$('#recoverBtn').onclick = () => kbCtx.recoverySheet();
(async () => {
	translateDom();
	invoke('set_tray_menu', { open: t('Открыть AttackShark Control Center'), quit: t('Выход') }).catch(() => {});
	setDevice(device, false);
	renderProfiles(); updatePill(); updateSync();
	requestAnimationFrame(moveIndicator);
	window.addEventListener('resize', moveIndicator);
	if (isTauri) {
		try { appVersion = await T.app.getVersion(); } catch {}
		invoke('set_close_to_tray', { enabled: store.get('closeToTray', true) });
		startScan(); startKbScan();
		setTimeout(() => checkUpdates(false), 4000);
	}
	const q = new URLSearchParams(location.search);
	if (!isTauri && q.has('demo')) { await dev.connect({ demo: true }); await kb.connect({ demo: true }); }
	if (q.get('dev')) setDevice(q.get('dev'), false);
	if (!isTauri && q.get('askskin')) { store.set(q.get('askskin') === 'mouse' ? 'mouseColorAsked' : 'kbColorAsked', false); setTimeout(() => askSkin(q.get('askskin')), 1500); }
	if (q.get('page')) go(q.get('page'), true); else go(DEV_HOME[device], true);
})();
