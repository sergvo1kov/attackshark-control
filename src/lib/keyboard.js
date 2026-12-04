// AttackShark Control Center — Attack Shark X68HE (Rongyuan RY5088) device layer.
//
// Protocol (decoded from the official "Attack Shark Driver v4", cross-checked with public RY5088 notes):
//   64-byte feature reports, report ID 0, vendor page 0xFFFF usage 2. Byte 0 = opcode, GET = SET | 0x80.
//   Checksum: 0xFF - (sum & 0xFF) of bytes 0..6 stored at byte 7 ("bit7"); LED sets use bytes 0..7 → byte 8.
//   Magnetic switches: 0x65 write / 0xE5 read with sub-ops (0 actuation, 1 release, 2/3 rapid-trigger
//   press/release sensitivity, 6 bottom dead zone, 251 top dead zone, 7 key mode, 9 snap partner, ...).
//   Travel values are stored as mm × step, step = 10 / 100 / 200 depending on firmware version.
//   Live travel: 0x1B 01 → input reports `05 1B lo hi idx` on usage 1.

import { t } from './i18n.js';
import { X68_MATRICES } from './x68-matrices.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tauri = () => globalThis.__TAURI__;

export const KB_CMD = {
	SET_REPORT: 0x03, SET_PROFILE: 0x04, SET_DEBOUNCE: 0x06, SET_LED: 0x07, SET_KBOPTION: 0x09, SET_KEYMATRIX: 0x0a,
	SET_MAGNET_REPORT: 0x1b, SET_MULTI_MAGNET: 0x65,
	GET_REPORT: 0x83, GET_PROFILE: 0x84, GET_DEBOUNCE: 0x86, GET_LED: 0x87, GET_KBOPTION: 0x89, GET_KEYMATRIX: 0x8a,
	GET_ID: 0x8f, GET_MULTI_MAGNET: 0xe5,
};
const OP = { TRAVEL: 0, LIFT: 1, RT_PRESS: 2, RT_LIFT: 3, DEADZONE: 6, MODE: 7, SNAP: 9, TOP_DEADZONE: 251 };
export const KEY_MODE = { NORMAL: 0, DKS: 2, MT: 3, TGL_HOLD: 4, TGL_DOTS: 5, SNAP: 7 };
const RT_FLAG = 0x80;
const POSITIONS = 128;

export const KB_LIGHT_MODES = [
	[0, t('Выключена')], [1, t('Статичная')], [2, t('Дыхание')], [3, t('Неон')], [4, t('Волна')], [5, t('Рябь')], [6, t('Капли')], [7, t('Змейка')],
	[8, t('Реакция на нажатие')], [9, t('Сходящиеся')], [10, t('Синус')], [11, t('Калейдоскоп')], [12, t('Линии')], [14, t('Лазер')],
	[15, t('Круги')], [16, t('Ослепление')], [17, t('Дождь')], [18, t('Метеор')], [19, t('Гаснет от нажатия')], [23, t('Поезд')], [24, t('Фейерверк')],
];
export const KB_RATES = [8000, 4000, 2000, 1000, 500, 250, 125];

function withChecksum(bytes, bit8 = false) {
	const a = new Uint8Array(64);
	a.set(bytes.slice(0, 64));
	const end = bit8 ? 8 : 7;
	let sum = 0;
	for (let i = 0; i < end; i++) sum += a[i];
	a[end] = 0xff - (sum & 0xff);
	return a;
}

/* ------------------------------ layout ------------------------------ */
const LABEL = {
	0x28: 'Enter', 0x29: 'Esc', 0x2a: 'Backspace', 0x2b: 'Tab', 0x2c: '', 0x2d: '-', 0x2e: '=', 0x2f: '[', 0x30: ']', 0x31: '\\',
	0x33: ';', 0x34: "'", 0x35: '`', 0x36: ',', 0x37: '.', 0x38: '/', 0x39: 'Caps', 0x49: 'Ins', 0x4a: 'Home', 0x4b: 'PgUp',
	0x4c: 'Del', 0x4d: 'End', 0x4e: 'PgDn', 0x4f: '→', 0x50: '←', 0x51: '↓', 0x52: '↑', 0xe0: 'Ctrl', 0xe1: 'Shift', 0xe2: 'Alt',
	0xe3: 'Win', 0xe4: 'Ctrl', 0xe5: 'Shift', 0xe6: 'Alt', 0xe7: 'Win', 0x65: 'Menu',
};
for (let i = 0; i < 26; i++) LABEL[0x04 + i] = String.fromCharCode(65 + i);
'1234567890'.split('').forEach((c, i) => (LABEL[0x1e + i] = c));
for (let i = 1; i <= 12; i++) LABEL[0x39 + i] = 'F' + i;
export const hidLabel = (u) => LABEL[u] ?? `0x${u.toString(16)}`;

const WIDTH = { 0x2a: 2, 0x2b: 1.5, 0x31: 1.5, 0x39: 1.75, 0x28: 2.25, 0xe1: 2.25, 0xe5: 1.75, 0x2c: 6.25, 0xe0: 1.25, 0xe3: 1.25, 0xe2: 1.25, 0xe6: 1.25, 0xe4: 1 };

/** Build drawable keys from a factory matrix: [{pos, hid, label, x, y, w}] in key units. */
export function buildLayout(matrix) {
	const keys = [];
	for (let pos = 0; pos < matrix.length / 4; pos++) {
		const e = matrix.slice(pos * 4, pos * 4 + 4);
		const row = pos % 6; const col = Math.floor(pos / 6);
		if (row === 0) continue; // hidden top row (Fn-layer helpers / encoder)
		let hid = 0; let label;
		if (e[0] === 0 && e[1] === 0 && e[3] === 0 && e[2]) hid = e[2];
		else if (e[0] === 10 && e[1] === 1) label = 'Fn';
		else continue;
		if (hid === 0x32 || hid === 0x64) continue; // ISO-only positions, absent on the ANSI board
		keys.push({ pos, row, col, hid, label: label ?? hidLabel(hid), w: hid ? WIDTH[hid] ?? 1 : 1 });
	}
	const rows = [1, 2, 3, 4, 5].map((r) => keys.filter((k) => k.row === r).sort((a, b) => a.col - b.col));
	rows.forEach((list, ri) => {
		let x = 0;
		for (const k of list) {
			if ([0x50, 0x51, 0x4f].includes(k.hid) && ri === 4) x = Math.max(x, 13 + [0x50, 0x51, 0x4f].indexOf(k.hid));
			if (k.hid === 0x52 && ri === 3) x = Math.max(x, 14);
			k.x = x; k.y = ri; x += k.w;
		}
	});
	return rows.flat();
}

/* ---------------------------- transports ---------------------------- */
class TauriKbTransport {
	constructor() { this.dataL = []; this.un = []; }
	async open() {
		this.info = await tauri().core.invoke('kb_open');
		this.un.push(await tauri().event.listen('kb-data', (e) => { const d = new Uint8Array(e.payload); this.dataL.forEach((f) => f(d)); }));
		this.un.push(await tauri().event.listen('kb-disconnected', () => this.onLost?.()));
	}
	async close() { this.un.forEach((u) => u()); this.un = []; await tauri().core.invoke('kb_close'); }
	send(a) { return tauri().core.invoke('kb_send', { data: Array.from(a) }); }
	async get() { return new Uint8Array(await tauri().core.invoke('kb_get')); }
	onData(f) { this.dataL.push(f); }
}

/** Simulated X68HE for previews: answers the same commands and fakes key travel. */
class MockKbTransport {
	constructor() {
		this.dataL = []; this.last = null; this.info = { pid: 0x502d, product: t('Демо: Attack Shark X68HE'), mode: 'wired', demo: true };
		this.m = X68_MATRICES[2472]; this.profile = 0; this.rate = 3; this.debounce = 2;
		this.led = [7, 1, 2, 3, (0 << 4) | 8, 0, 200, 255]; this.opt = [0x89, 0, 0, 1, 2, 0];
		this.ops = {};
		const two = (v) => Array.from({ length: POSITIONS }, () => [v & 255, v >> 8]).flat();
		this.ops[OP.TRAVEL] = two(120); this.ops[OP.LIFT] = two(120); this.ops[OP.RT_PRESS] = two(15); this.ops[OP.RT_LIFT] = two(15);
		this.ops[OP.DEADZONE] = two(20); this.ops[OP.MODE] = new Array(POSITIONS).fill(0); this.ops[OP.SNAP] = new Array(POSITIONS).fill(0);
		this.ops[OP.TOP_DEADZONE] = new Array(POSITIONS).fill(10);
		this.keymap = [...this.m];
	}
	async open() {
		// fake typing on W A S D so the live view moves in the demo
		const keys = [this.m.indexOf(26) / 4, this.m.indexOf(4) / 4, this.m.indexOf(22) / 4, this.m.indexOf(7) / 4].map((p) => Math.floor(p));
		let t = 0;
		this.timer = setInterval(() => {
			if (!this.stream) return;
			t += 1;
			keys.forEach((pos, i) => {
				const v = Math.max(0, Math.sin(t / 6 + i * 1.7)) * 380;
				this.emit([5, 0x1b, Math.round(v) & 255, Math.round(v) >> 8, pos]);
			});
		}, 40);
	}
	async close() { clearInterval(this.timer); }
	emit(a) { const d = new Uint8Array(a); this.dataL.forEach((f) => f(d)); }
	async send(a) {
		const c = a[0]; this.last = Array.from(a);
		if (c === KB_CMD.SET_MAGNET_REPORT) this.stream = !!a[1];
		if (c === 0x1c && a[1] === 1) this.calT = 0;
		if (c === KB_CMD.SET_PROFILE) this.profile = a[1];
		if (c === KB_CMD.SET_REPORT) this.rate = a[2];
		if (c === KB_CMD.SET_DEBOUNCE) this.debounce = a[1];
		if (c === KB_CMD.SET_LED) this.led = Array.from(a.slice(0, 8));
		if (c === KB_CMD.SET_KBOPTION) this.opt = [0x89, 0, a[2], a[3], a[4], a[5]];
		if (c === KB_CMD.SET_KEYMATRIX && a[2] !== 0xff) this.keymap.splice(a[2] * 4, 4, ...a.slice(8, 12));
		if (c === KB_CMD.SET_MULTI_MAGNET) {
			const op = a[1]; const arr = this.ops[op];
			if (arr && a[2] === 1) for (let i = 0; i < 56; i++) { const idx = a[3] * 56 + i; if (idx < arr.length) arr[idx] = a[8 + i]; }
		}
		return 64;
	}
	async get() {
		await sleep(3);
		const c = this.last?.[0]; const out = new Uint8Array(64);
		if (c === KB_CMD.GET_ID) out.set([0x8f, 2472 & 255, 2472 >> 8, 0, 0, 0, 0, 0x04, 0x04]);
		else if (c === KB_CMD.GET_PROFILE) out.set([0x84, this.profile]);
		else if (c === KB_CMD.GET_REPORT) out.set([0x83, 0, this.rate]);
		else if (c === KB_CMD.GET_DEBOUNCE) out.set([0x86, this.debounce]);
		else if (c === KB_CMD.GET_LED) out.set([0x87, ...this.led.slice(1)]);
		else if (c === KB_CMD.GET_KBOPTION) out.set(this.opt);
		else if (c === KB_CMD.GET_KEYMATRIX) out.set(this.keymap.slice(this.last[3] * 64, this.last[3] * 64 + 64));
		else if (c === KB_CMD.GET_MULTI_MAGNET && this.last[1] === 254) {
			// calibration readout: keys get "pressed" one by one in the demo
			this.calT = (this.calT ?? 0) + 1;
			const arr = []; for (let p = 0; p < POSITIONS; p++) { const v = Math.max(0, Math.min(340, (this.calT * 9 - (p % 40) * 6))); arr.push(v & 255, v >> 8); }
			out.set(arr.slice(this.last[3] * 64, this.last[3] * 64 + 64));
		}
		else if (c === KB_CMD.GET_MULTI_MAGNET) { const arr = this.ops[this.last[1]] ?? []; out.set(arr.slice(this.last[3] * 64, this.last[3] * 64 + 64)); }
		return out;
	}
	onData(f) { this.dataL.push(f); }
}

/* ------------------------------ device ------------------------------ */
export class SharkKeyboard extends EventTarget {
	constructor() {
		super();
		this.t = null; this.chain = Promise.resolve();
		this.state = this.empty();
		this.timers = new Map();
	}
	empty() {
		return { connected: false, demo: false, devId: 0, version: 0, step: 100, profile: 0, rate: 1000, debounce: 0, led: null,
			opt: null, keys: [], known: true, mag: null, keymap: [], streaming: false, busy: false };
	}
	emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
	get isTauri() { return !!tauri()?.core; }

	async scan() { if (!this.isTauri) return null; try { return await tauri().core.invoke('kb_scan'); } catch { return null; } }

	async connect({ demo = false } = {}) {
		if (this.state.connected) return;
		const t = demo || !this.isTauri ? new MockKbTransport() : new TauriKbTransport();
		await t.open();
		this.t = t; t.onLost = () => this.lost();
		t.onData((d) => this.onData(d));
		Object.assign(this.state, { connected: true, demo: !!t.info?.demo });
		try {
			await this.identify();
			await this.loadAll();
		} catch (e) {
			await this.lost();
			throw e;
		}
		this.emit('connection', this.state);
	}

	async lost() {
		if (!this.t) return;
		this.timers.forEach((x) => clearTimeout(x)); this.timers.clear();
		try { await this.t.close(); } catch {}
		this.t = null; this.state = this.empty();
		this.emit('connection', this.state);
	}
	disconnect() { return this.lost(); }

	exclusive(fn) {
		const run = this.chain.then(async () => {
			if (!this.t) throw new Error(t('Клавиатура не подключена'));
			this.setBusy(true);
			try { return await fn(); } finally { this.setBusy(false); }
		});
		this.chain = run.catch(() => {});
		return run;
	}
	setBusy(b) { if (this.state.busy !== b) { this.state.busy = b; this.emit('busy', b); } }

	async raw(bytes, { bit8 = false, read = false, wait = 8 } = {}) {
		await this.t.send(withChecksum(bytes, bit8));
		if (!read) { await sleep(wait); return null; }
		await sleep(wait);
		return this.t.get();
	}
	cmd(bytes, opts) { return this.exclusive(() => this.raw(bytes, opts)); }

	async identify() {
		const r = await this.cmd([KB_CMD.GET_ID], { read: true });
		if (!r || r[0] !== KB_CMD.GET_ID) throw new Error(t('Клавиатура не ответила на запрос модели'));
		const s = this.state;
		s.devId = r[1] | (r[2] << 8) | (r[3] << 16) | (r[4] << 24);
		s.version = r[7] | (r[8] << 8);
		s.step = s.version >= 1280 ? 200 : s.version >= 768 ? 100 : 10;
		s.known = !!X68_MATRICES[s.devId];
		s.matrix = X68_MATRICES[s.devId] ?? X68_MATRICES[2472];
		s.keys = buildLayout(s.matrix);
		s.topDeadZone = s.version >= 1024;
	}

	async loadAll() {
		const s = this.state;
		const p = await this.cmd([KB_CMD.GET_PROFILE], { read: true }); s.profile = p?.[1] ?? 0;
		await this.loadProfileData();
	}

	async loadProfileData() {
		const s = this.state;
		const rr = await this.cmd([KB_CMD.GET_REPORT], { read: true }); s.rate = KB_RATES[rr?.[2]] ?? 1000;
		const db = await this.cmd([KB_CMD.GET_DEBOUNCE], { read: true }); s.debounce = db?.[1] ?? 0;
		const led = await this.cmd([KB_CMD.GET_LED], { read: true });
		if (led) s.led = { mode: led[1], speed: 4 - led[2], bright: led[3], option: led[4] >> 4, dazzle: (led[4] & 15) === 8, rgb: { r: led[5], g: led[6], b: led[7] } };
		const o = await this.cmd([KB_CMD.GET_KBOPTION], { read: true });
		if (o) s.opt = { os: o[1], fnIndex: o[2], antiMistouch: !!o[3], rtStab: o[4] > 5 ? 0 : o[4] * 25, wasdSwap: o[5] === 1 };
		s.mag = await this.readMagnet();
		s.keymap = await this.readKeymap(s.profile, 0);
		this.emit('state', s);
	}

	async readPages(op, pages) {
		return this.exclusive(async () => {
			let out = [];
			for (let page = 0; page < pages; page++) {
				const r = await this.raw([KB_CMD.GET_MULTI_MAGNET, op, 1, page], { read: true });
				out = out.concat(Array.from(r ?? new Uint8Array(64)));
			}
			return out;
		});
	}
	static words(bytes) { const w = []; for (let i = 0; i + 1 < bytes.length && w.length < POSITIONS; i += 2) w.push(bytes[i] | (bytes[i + 1] << 8)); return w; }

	async readMagnet() {
		const s = this.state;
		const mode = (await this.readPages(OP.MODE, 2)).slice(0, POSITIONS);
		const w = async (op) => SharkKeyboard.words(await this.readPages(op, 4));
		const mag = {
			mode, travel: await w(OP.TRAVEL), lift: await w(OP.LIFT), rtPress: await w(OP.RT_PRESS), rtLift: await w(OP.RT_LIFT),
			deadzone: await w(OP.DEADZONE), snap: (await this.readPages(OP.SNAP, 2)).slice(0, POSITIONS),
			topDeadzone: s.topDeadZone ? (await this.readPages(OP.TOP_DEADZONE, 2)).slice(0, POSITIONS) : null,
		};
		return mag;
	}

	async readKeymap(profile, layer) {
		return this.exclusive(async () => {
			let out = [];
			for (let page = 0; page < 8; page++) {
				const r = await this.raw([KB_CMD.GET_KEYMATRIX, profile, 0xff, page, layer], { read: true });
				out = out.concat(Array.from(r ?? new Uint8Array(64)));
			}
			return out.slice(0, POSITIONS * 4);
		});
	}

	onData(d) {
		if (d[0] === 5 && d[1] === 0x1b) {
			const raw = this.state.step === 10 ? d[2] : d[2] | (d[3] << 8);
			this.emit('travel', { pos: d[4], mm: raw / this.state.step });
		}
	}

	/* ---------------- magnetic writes ---------------- */
	/** Write whole per-key arrays for the given ops; only the very last page carries the "save" flag. */
	async writeOps(list) {
		return this.exclusive(async () => {
			for (let li = 0; li < list.length; li++) {
				const { op, bytes } = list[li];
				const pages = Math.ceil(bytes.length / 56);
				for (let page = 0; page < pages; page++) {
					const last = li === list.length - 1 && page === pages - 1;
					const chunk = bytes.slice(page * 56, page * 56 + 56);
					const pkt = [KB_CMD.SET_MULTI_MAGNET, op, 1, page, last ? 1 : 0, 0, 0, 0, ...chunk];
					await this.raw(pkt, { wait: 6 });
				}
			}
			await sleep(150);
			return true;
		});
	}
	static wordBytes(words) { const b = []; for (let i = 0; i < POSITIONS; i++) { const v = Math.max(0, Math.round(words[i] ?? 0)); b.push(v & 255, (v >> 8) & 255); } return b; }

	/** Apply magnetic settings to a set of matrix positions. Values in millimetres. */
	setKeys(positions, patch) {
		const m = this.state.mag; const st = this.state.step;
		const ops = new Set();
		for (const p of positions) {
			if (patch.travel != null) { m.travel[p] = patch.travel * st; ops.add(OP.TRAVEL); }
			if (patch.lift != null) { m.lift[p] = patch.lift * st; ops.add(OP.LIFT); }
			if (patch.rtPress != null) { m.rtPress[p] = patch.rtPress * st; ops.add(OP.RT_PRESS); }
			if (patch.rtLift != null) { m.rtLift[p] = patch.rtLift * st; ops.add(OP.RT_LIFT); }
			if (patch.deadzone != null) { m.deadzone[p] = patch.deadzone * st; ops.add(OP.DEADZONE); }
			if (patch.topDeadzone != null && m.topDeadzone) { m.topDeadzone[p] = Math.min(255, patch.topDeadzone * st); ops.add(OP.TOP_DEADZONE); }
			if (patch.rt != null) {
				const base = m.mode[p] & 0x7f;
				m.mode[p] = patch.rt ? base | RT_FLAG : base; ops.add(OP.MODE);
			}
		}
		for (const op of ops) this.pendingOps.add(op);
		this.scheduleMag();
	}
	pendingOps = new Set();
	scheduleMag() {
		clearTimeout(this.timers.get('mag'));
		this.emit('pending', 1);
		this.timers.set('mag', setTimeout(() => this.flushMag(), 350));
	}
	async flushMag() {
		const m = this.state.mag; const ops = [...this.pendingOps]; this.pendingOps.clear();
		if (!ops.length) return;
		// mode first (like the official driver), then the travel tables
		ops.sort((a, b) => (a === OP.MODE ? -1 : b === OP.MODE ? 1 : a - b));
		const list = ops.map((op) => {
			if (op === OP.MODE) return { op, bytes: m.mode.slice(0, POSITIONS) };
			if (op === OP.SNAP) return { op, bytes: m.snap.slice(0, POSITIONS) };
			if (op === OP.TOP_DEADZONE) return { op, bytes: m.topDeadzone.slice(0, POSITIONS).map((v) => Math.round(v)) };
			const key = { [OP.TRAVEL]: 'travel', [OP.LIFT]: 'lift', [OP.RT_PRESS]: 'rtPress', [OP.RT_LIFT]: 'rtLift', [OP.DEADZONE]: 'deadzone' }[op];
			return { op, bytes: SharkKeyboard.wordBytes(m[key]) };
		});
		try { await this.writeOps(list); this.emit('saved', 'mag'); } catch (e) { this.emit('failed', { key: 'mag', error: e }); }
		this.emit('pending', 0);
	}

	/** Snap Tap pairs: both keys get mode 7 and point at each other. */
	setSnapPair(a, b, on) {
		const m = this.state.mag;
		for (const [x, y] of [[a, b], [b, a]]) {
			const rt = m.mode[x] & RT_FLAG;
			m.mode[x] = (on ? KEY_MODE.SNAP : KEY_MODE.NORMAL) | rt;
			m.snap[x] = on ? y : 0;
		}
		this.pendingOps.add(OP.MODE); this.pendingOps.add(OP.SNAP); this.scheduleMag();
	}
	snapPairs() {
		const m = this.state.mag; if (!m) return [];
		const pairs = [];
		for (let p = 0; p < POSITIONS; p++) if ((m.mode[p] & 0x7f) === KEY_MODE.SNAP && m.snap[p] > p) pairs.push([p, m.snap[p]]);
		return pairs;
	}
	keyInfo(p) {
		const m = this.state.mag; const st = this.state.step;
		return {
			mode: m.mode[p] & 0x7f, rt: !!(m.mode[p] & RT_FLAG), travel: m.travel[p] / st, lift: m.lift[p] / st,
			rtPress: m.rtPress[p] / st, rtLift: m.rtLift[p] / st, deadzone: m.deadzone[p] / st,
			topDeadzone: m.topDeadzone ? m.topDeadzone[p] / st : null,
		};
	}

	/* ---------------- other settings ---------------- */
	async setRate(hz) { await this.cmd([KB_CMD.SET_REPORT, 0, KB_RATES.indexOf(hz)], { wait: 100 }); this.state.rate = hz; this.emit('saved', 'rate'); }
	async setDebounce(v) { await this.cmd([KB_CMD.SET_DEBOUNCE, v], { wait: 100 }); this.state.debounce = v; this.emit('saved', 'debounce'); }
	async setProfile(p) {
		await this.cmd([KB_CMD.SET_PROFILE, p], { wait: 150 });
		this.state.profile = p;
		await this.loadProfileData();
	}
	setOptions(patch) {
		Object.assign(this.state.opt, patch);
		clearTimeout(this.timers.get('opt'));
		this.timers.set('opt', setTimeout(async () => {
			const o = this.state.opt;
			try { await this.cmd([KB_CMD.SET_KBOPTION, 0, o.fnIndex, o.antiMistouch ? 1 : 0, Math.round(o.rtStab / 25), o.wasdSwap ? 1 : 0], { wait: 100 }); this.emit('saved', 'opt'); }
			catch (e) { this.emit('failed', { key: 'opt', error: e }); }
		}, 250));
	}
	setLight(patch) {
		Object.assign(this.state.led, patch);
		clearTimeout(this.timers.get('led'));
		this.timers.set('led', setTimeout(async () => {
			const L = this.state.led; let { r, g, b } = L.rgb;
			if (r === 255 && g === 255 && b === 255) { r = 250; g = 250; b = 250; } // the firmware reserves pure white
			const option = L.mode === 13 ? L.option << 4 : (L.option << 4) | (L.dazzle ? 8 : 7);
			try { await this.cmd([KB_CMD.SET_LED, L.mode, 4 - L.speed, L.bright, option, r, g, b], { bit8: true, wait: 100 }); this.emit('saved', 'led'); }
			catch (e) { this.emit('failed', { key: 'led', error: e }); }
		}, 200));
	}
	/** Remap one key on the base layer: entry = [type, b1, b2, b3]. */
	async setKeyEntry(pos, entry) {
		const s = this.state;
		await this.cmd([KB_CMD.SET_KEYMATRIX, s.profile, pos, 0, 0, 1, 0, 0, ...entry], { wait: 80 });
		s.keymap.splice(pos * 4, 4, ...entry);
		this.emit('saved', 'keymap');
	}
	defaultEntry(pos) { return this.state.matrix.slice(pos * 4, pos * 4 + 4); }

	/* ---------------- service: reset, calibration, firmware ---------------- */
	async factoryReset() {
		await this.cmd([0x01], { wait: 2000 });
		await this.loadAll();
	}

	/** Threshold of the travel readout that counts a key as fully pressed (official driver). */
	get calibThreshold() { return this.state.version && this.state.version < 768 ? 1 : 300; }
	async calibStart() {
		await this.setStream(false);
		await this.cmd([0x1c, 1], { wait: 120 });
		await this.cmd([0x1c, 0], { wait: 120 });
		await this.cmd([0x1e, 1], { wait: 300 });
	}
	/** Raw travel per matrix position while calibrating. */
	async calibRead() { return SharkKeyboard.words(await this.readPages(254, 4)); }
	async calibFinish() {
		await this.cmd([0x1e, 0], { wait: 500 });
		this.state.mag = await this.readMagnet();
		this.emit('state', this.state);
	}

	/** Ask the vendor server for the latest firmware of this exact model revision. */
	async fwCheck() {
		const s = this.state;
		if (s.demo || !this.isTauri) return { version: 'v405', file_path: 'demo', newer: true, label: '4.05' };
		const info = await tauri().core.invoke('kb_fw_check', { devId: s.devId });
		if (!info) return null;
		const first = info.version.split('_').filter(Boolean)[0] ?? '';
		const num = parseInt((first.match(/\d+/g) ?? []).join('') || '0', 16);
		return { ...info, newer: num > s.version, label: (num >> 8).toString(16) + '.' + (num & 255).toString(16).padStart(2, '0') };
	}
	async fwDownload(info) {
		if (this.state.demo || !this.isTauri) { await sleep(600); return { size: 118784, source: t('демо') }; }
		return tauri().core.invoke('kb_fw_download', { filePath: info.file_path, version: info.version });
	}
	async fwPickFile() {
		if (!this.isTauri) return null;
		return tauri().core.invoke('kb_fw_pick_file');
	}
	/** Flash the loaded image. Resolves when the bootloader confirms; the board then reboots. */
	async fwFlash(onProgress) {
		if (this.state.demo || !this.isTauri) {
			for (let i = 0; i <= 50; i++) { onProgress?.({ stage: i === 0 ? 'boot' : 'write', progress: i / 50 }); await sleep(60); }
			onProgress?.({ stage: 'verify', progress: 1 });
			return true;
		}
		await this.setStream(false);
		const un = await tauri().event.listen('kb-flash', (e) => onProgress?.(e.payload));
		try {
			this.timers.forEach((x) => clearTimeout(x)); this.timers.clear();
			await tauri().core.invoke('kb_fw_flash');
			return true;
		} finally {
			un();
			// the worker already released the device; reset local state so the app reconnects after reboot
			this.un?.(); try { this.t?.un?.forEach((u) => u()); } catch {}
			this.t = null; this.state = this.empty();
			this.emit('connection', this.state);
		}
	}

	async setStream(on) {
		if (!this.t || this.state.streaming === on) return;
		this.state.streaming = on;
		try { await this.cmd([KB_CMD.SET_MAGNET_REPORT, on ? 1 : 0], { wait: 20 }); } catch {}
	}
}
