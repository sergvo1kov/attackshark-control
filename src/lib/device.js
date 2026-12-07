// AttackShark Control Center — device layer.
// Wraps the protocol library with: a Tauri HID transport, a serialized/coalescing write queue,
// per-profile state cache, X11-specific button slot mapping, and a demo (mock) device for previews.

import { t } from './i18n.js';
import {
	AttackSharkX11,
	ConnectionMode,
	ReportId,
	ReportReadLength,
	DpiBuilder,
	DPIChangeIndication,
	LightingSettingsBuilder,
	PollingRateBuilder,
	ButtonMappingBuilder,
	SlotButton,
	FirmwareAction,
	MacroBuilder,
	MacroAction,
	MacroActionDirection,
	MacroType,
	ProfileSettingsBuilder,
	handleResponseDpi,
	handleResponseLightingSettings,
	handleResponsePollingRate,
	handleProfileSettings,
	CommandConfirmation,
	keyboardKeypadPage,
} from './shark-protocol.js';

export { FirmwareAction, MacroType, DPIChangeIndication, ConnectionMode };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tauri = () => globalThis.__TAURI__;

/* ------------------------------------------------------------------ */
/* Physical buttons of the X11 → write-side slot numbers               */
/* ------------------------------------------------------------------ */
export const X11_BUTTONS = [
	{ id: 'left', slot: 1, name: t('Левая кнопка') },
	{ id: 'right', slot: 2, name: t('Правая кнопка') },
	{ id: 'middle', slot: 3, name: t('Нажатие колеса') },
	{ id: 'forward', slot: 7, name: t('Боковая «вперёд»') },
	{ id: 'back', slot: 8, name: t('Боковая «назад»') },
	{ id: 'dpi', slot: 6, name: t('Кнопка DPI') },
	{ id: 'wheelUp', slot: 17, name: t('Колесо вверх') },
	{ id: 'wheelDown', slot: 18, name: t('Колесо вниз') },
];

export const DEFAULT_SLOTS = {
	1: [FirmwareAction.LEFT_CLICK, 0, 0],
	2: [FirmwareAction.RIGHT_CLICK, 0, 0],
	3: [FirmwareAction.MIDDLE_CLICK, 0, 0],
	4: [FirmwareAction.DISABLE_BUTTON, 0, 0],
	5: [FirmwareAction.DISABLE_BUTTON, 0, 0],
	6: [FirmwareAction.DPI_CYCLE, 0, 0],
	7: [FirmwareAction.FORWARD, 0, 0],
	8: [FirmwareAction.BACKWARD, 0, 0],
	17: [FirmwareAction.SCROLL_UP, 0, 0],
	18: [FirmwareAction.SCROLL_DOWN, 0, 0],
};
const defaultSlot = (n) => DEFAULT_SLOTS[n] ?? [FirmwareAction.DISABLE_BUTTON, 0, 0];

// The X11 firmware returns some slots in different positions than they were written
// (see docs/protocols/button-mapping.md in the protocol repo). write slot → read slot:
const WRITE_TO_READ = { 6: 8, 7: 5, 8: 6, 17: 18, 18: 17 };
const readPosOf = (writeSlot) => WRITE_TO_READ[writeSlot] ?? writeSlot;
const READ_TO_WRITE = Object.fromEntries(Object.entries(WRITE_TO_READ).map(([w, r]) => [r, Number(w)]));

function parseButtonReadback(buf) {
	const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
	let sum = 0;
	for (let i = 3; i <= 56; i++) sum += buf[i];
	if ((sum & 0xffff) !== view.getUint16(57)) throw new Error(t('Неверная контрольная сумма кнопок'));
	const slots = {};
	for (let w = 1; w <= 18; w++) {
		if (w === 5) { slots[5] = defaultSlot(5); continue; } // slot 5 has no physical button on the X11
		const r = readPosOf(w);
		const o = 3 + (r - 1) * 3;
		slots[w] = [buf[o], buf[o + 1], buf[o + 2]];
	}
	return slots;
}

function buildButtonMapping(profile, slots) {
	const b = new ButtonMappingBuilder({ profileId: profile });
	for (let n = 1; n <= 18; n++) {
		let [a, m, k] = slots[n] ?? defaultSlot(n);
		if (a === FirmwareAction.MODE_KEY) [a, m, k] = defaultSlot(n); // never write the mode key into a real button
		b.setButton(n, new SlotButton(a, m, k));
	}
	return b;
}

/* ------------------------------------------------------------------ */
/* Transports                                                           */
/* ------------------------------------------------------------------ */
class TauriTransport {
	constructor() { this.dataL = []; this.errL = []; this.un = []; this.info = null; }
	async open() {
		const { invoke } = tauri().core;
		const { listen } = tauri().event;
		this.info = await invoke('hid_open');
		this.un.push(await listen('hid-data', (e) => { const d = new Uint8Array(e.payload); this.dataL.forEach((f) => f(d)); }));
		this.un.push(await listen('hid-error', (e) => { const er = new Error(String(e.payload)); this.errL.forEach((f) => f(er)); }));
	}
	async close() { this.un.forEach((u) => u()); this.un = []; await tauri().core.invoke('hid_close'); }
	sendFeatureReport(data) { return tauri().core.invoke('hid_send_feature', { data: Array.from(data) }); }
	async getFeatureReport(reportId, length) {
		return new Uint8Array(await tauri().core.invoke('hid_get_feature', { reportId, length }));
	}
	onData(f) { this.dataL.push(f); }
	onError(f) { this.errL.push(f); }
}

/** Feature report lengths (with the report id) the X11 declares over USB cable. */
const WIRED_READ_LENGTH = { [ReportId.DPI]: 52, [ReportId.LIGHTING_SETTINGS]: 13, [ReportId.PROFILE_SETTING]: 6 };

/** Simulated X11 used when the app runs outside Tauri (browser preview) or in demo mode. */
class MockTransport {
	constructor() {
		this.dataL = []; this.errL = []; this.store = new Map(); this.pendingRead = null;
		this.profile = 2; this.maxProfiles = 5; this.battery = 76;
		this.info = { pid: ConnectionMode.Wireless, product: t('Демо: Attack Shark X11'), mode: 'wireless', demo: true };
	}
	async open() {
		setTimeout(() => this.emit([0x03, 0x55, 0x40, 0x01, this.battery]), 600);
		this.timer = setInterval(() => { this.battery = Math.max(5, this.battery - 1); this.emit([0x03, 0x55, 0x40, 0x01, this.battery]); }, 45000);
	}
	async close() { clearInterval(this.timer); }
	emit(arr) { const d = new Uint8Array(arr); this.dataL.forEach((f) => f(d)); }
	async sendFeatureReport(data) {
		const id = data[0];
		if (id === 0xa0) { this.pendingRead = { id: data[1], len: data[2], param: data[4] }; return data.length; }
		if (id === ReportId.PROFILE_SETTING) { this.profile = data[2]; this.maxProfiles = data[4]; }
		else this.store.set(`${id}:${data[2]}`, Uint8Array.from(data));
		setTimeout(() => this.emit([0x03, 0x55, 0x50, 0x00, id]), 30 + Math.random() * 60);
		return data.length;
	}
	async getFeatureReport(id, len) {
		await sleep(15);
		if (id === 0xa0) return new Uint8Array([0xa0, this.pendingRead ? 1 : 0, 0, 0, 0, 0, 0, 0]);
		const p = this.pendingRead?.param ?? 1; this.pendingRead = null;
		const out = new Uint8Array(len);
		const mode = ConnectionMode.Wireless;
		if (id === ReportId.PROFILE_SETTING) { out.set(new ProfileSettingsBuilder({ currentProfileId: this.profile, maxProfileCount: this.maxProfiles }).build(mode).subarray(0, len)); return out; }
		let src = this.store.get(`${id}:${p}`);
		if (!src) {
			if (id === ReportId.DPI) src = new DpiBuilder({ profileId: p, currentStage: 2 }).build(mode);
			if (id === ReportId.LIGHTING_SETTINGS) src = new LightingSettingsBuilder({ profileId: p, lightMode: 1, rgb: { r: 120, g: 80, b: 255 }, brightnessLevel: 6 }).build(mode);
			if (id === ReportId.POLLING_RATE) src = new PollingRateBuilder({ profileId: p, rate: 1000 }).build(mode);
			if (id === ReportId.BUTTON_MAPPING) src = buildButtonMapping(p, {}).build(mode);
		}
		out.set(src.subarray(0, len));
		if (id === ReportId.BUTTON_MAPPING) { // mimic the firmware's readback reordering
			const w = Uint8Array.from(out);
			for (let r = 1; r <= 18; r++) {
				const ws = READ_TO_WRITE[r] ?? r; const o = 3 + (r - 1) * 3; const wo = 3 + (ws - 1) * 3;
				if (r === 7) out.set([FirmwareAction.MODE_KEY, 0, 0], o); else out.set(w.subarray(wo, wo + 3), o);
			}
			let s = 0; for (let i = 3; i <= 56; i++) s += out[i];
			new DataView(out.buffer).setUint16(57, s & 0xffff);
		}
		return out;
	}
	onData(f) { this.dataL.push(f); }
	onError(f) { this.errL.push(f); }
}

/* ------------------------------------------------------------------ */
/* Device facade used by the UI                                         */
/* ------------------------------------------------------------------ */
export class SharkDevice extends EventTarget {
	constructor() {
		super();
		this.driver = null; this.transport = null;
		this.state = this.emptyState();
		this.chain = Promise.resolve();
		this.timers = new Map();
		this.dirty = new Set();
	}

	emptyState() {
		return { connected: false, demo: false, mode: null, product: '', profile: 1, profileCount: 5,
			dpi: null, light: null, rate: 1000, slots: {}, battery: null, busy: false };
	}

	emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
	get isTauri() { return !!tauri()?.core; }
	get mode() { return this.state.mode === 'wired' ? ConnectionMode.Wired : ConnectionMode.Wireless; }

	async scan() {
		if (!this.isTauri) return null;
		try { return await tauri().core.invoke('hid_scan'); } catch { return null; }
	}

	async connect({ demo = false } = {}) {
		if (this.state.connected) return true;
		this.transport = demo || !this.isTauri ? new MockTransport() : new TauriTransport();
		const driver = new AttackSharkX11({ transport: this.transport, logger: null });
		try {
			await driver.open();
		} catch (e) {
			this.transport = null;
			throw e;
		}
		this.driver = driver;
		const info = this.transport.info ?? {};
		driver.productId = info.pid;
		Object.assign(this.state, { connected: true, demo: !!info.demo, mode: info.pid === ConnectionMode.Wired ? 'wired' : 'wireless', product: info.product ?? 'Attack Shark X11' });

		this.transport.onData((d) => this.handleRawEvent(d));
		driver.on('batteryChange', (status, percent) => { this.state.battery = { status, percent }; this.emit('battery', this.state.battery); });
		driver.on('profileChanged', (p) => { this.loadProfile(Number(p)).catch(() => {}); });
		driver.on('error', () => this.handleLost());
		if (this.transport instanceof TauriTransport) {
			this.lostUn = await tauri().event.listen('hid-disconnected', () => this.handleLost());
		}
		this.emit('connection', this.state);
		await this.loadAll();
		return true;
	}

	async handleLost() {
		if (!this.state.connected) return;
		try { this.lostUn?.(); } catch {}
		try { await this.driver?.close(); } catch {}
		this.driver = null; this.transport = null;
		this.timers.forEach((t) => clearTimeout(t)); this.timers.clear();
		this.state = this.emptyState();
		this.emit('connection', this.state);
	}

	async disconnect() { await this.handleLost(); }

	/** Run a device operation exclusively (writes and reads must never overlap). */
	exclusive(fn) {
		const run = this.chain.then(async () => {
			if (!this.driver) throw new Error(t('Мышь не подключена'));
			this.setBusy(true);
			try { return await fn(this.driver); } finally { this.setBusy(false); }
		});
		this.chain = run.catch(() => {});
		return run;
	}

	setBusy(b) { if (this.state.busy !== b) { this.state.busy = b; this.emit('busy', b); } }

	async send(fnBuild, what) {
		return this.exclusive(async (d) => {
			let lastErr;
			for (let attempt = 0; attempt < 3; attempt++) {
				try {
					const r = await fnBuild(d);
					await sleep(60);
					if (r !== CommandConfirmation.Success) throw new Error(t('Мышь отклонила команду ({0})', what));
					return true;
				} catch (e) { lastErr = e; await sleep(200); }
			}
			throw lastErr;
		});
	}

	read(reportId, length, param) {
		// By cable the mouse declares shorter reports than through the receiver (wired HID descriptor):
		// ask for the wired length, then pad to the size the parsers expect.
		const wired = this.state.mode === 'wired' ? WIRED_READ_LENGTH[reportId] : undefined;
		return this.exclusive(async (d) => {
			const r = await d.getFeatureReport(reportId, wired ?? length, param);
			if (!wired || r.length >= length) return r;
			const out = new Uint8Array(length); out.set(r.subarray(0, Math.min(r.length, wired))); return out;
		});
	}

	async loadAll() {
		try {
			const ps = handleProfileSettings(await this.read(ReportId.PROFILE_SETTING, ReportReadLength.PROFILE_SETTING, 0x00));
			this.state.profile = ps.getCurrentProfile() || 1;
			this.state.profileCount = ps.getMaxProfileCount() || 5;
		} catch (e) { console.warn('profile read failed', e); }
		await this.loadProfile(this.state.profile);
	}

	async loadProfile(p) {
		this.state.profile = p;
		const s = this.state;
		this.emit('loading', true);
		try {
			try { s.dpi = handleResponseDpi(await this.read(ReportId.DPI, ReportReadLength.DPI, p)); }
			catch (e) { console.warn('dpi read failed', e); s.dpi = new DpiBuilder({ profileId: p }); }
			s.dpi.setProfileId(p);
			try { s.light = handleResponseLightingSettings(await this.read(ReportId.LIGHTING_SETTINGS, ReportReadLength.LIGHTING_SETTINGS, p)); }
			catch (e) { console.warn('light read failed', e); s.light = new LightingSettingsBuilder({ profileId: p }); }
			s.light.setProfileId(p);
			try { s.rate = Number(handleResponsePollingRate(await this.read(ReportId.POLLING_RATE, ReportReadLength.POLLING_RATE, p))); }
			catch (e) { console.warn('rate read failed', e); s.rate = 1000; }
			try { s.slots = parseButtonReadback(await this.read(ReportId.BUTTON_MAPPING, ReportReadLength.BUTTON_MAPPING, p)); }
			catch (e) { console.warn('buttons read failed', e); s.slots = {}; for (let n = 1; n <= 18; n++) s.slots[n] = defaultSlot(n); }
		} finally {
			this.emit('loading', false);
			this.emit('state', s);
		}
	}

	/** Debounced, coalesced write: only the latest state of a given report gets sent. */
	schedule(key, delay = 280) {
		clearTimeout(this.timers.get(key));
		this.dirty.add(key);
		this.emit('pending', this.dirty.size);
		this.timers.set(key, setTimeout(() => this.flush(key), delay));
	}

	async flush(key) {
		this.timers.delete(key);
		const s = this.state;
		try {
			if (key === 'dpi') await this.send((d) => d.setDpi(s.dpi), 'DPI');
			else if (key === 'light') await this.send((d) => d.setLightingSettings(s.light), t('подсветка'));
			else if (key === 'rate') await this.send((d) => d.setPollingRate(new PollingRateBuilder({ profileId: s.profile, rate: s.rate })), t('частота опроса'));
			else if (key === 'buttons') await this.send((d) => d.setButtonMapping(buildButtonMapping(s.profile, s.slots)), t('кнопки'));
			this.dirty.delete(key);
			this.emit('saved', key);
		} catch (e) {
			this.dirty.delete(key);
			this.emit('failed', { key, error: e });
		} finally {
			this.emit('pending', this.dirty.size);
		}
	}

	/* ---- DPI ---- */
	setDpiValue(stage, value) { this.state.dpi.setDpiValue(stage, value); this.schedule('dpi'); }
	setDpiColor(stage, rgb) { this.state.dpi.setRGB(stage, rgb); this.schedule('dpi'); }
	setStageCount(n) {
		const d = this.state.dpi; d.setActiveStages((1 << n) - 1);
		if (d.getCurrentStage() > n) d.setCurrentStage(n);
		this.schedule('dpi');
	}
	stageCount() { const m = this.state.dpi?.getActiveStages() ?? 0x3f; let n = 0; while (n < 8 && (m >> n) & 1) n++; return Math.max(1, n); }
	setCurrentStage(stage) { this.state.dpi.setCurrentStage(stage); this.schedule('dpi', 120); }
	setIndicator(mode) { this.state.dpi.setDPIChangeIndication(mode); this.schedule('dpi'); }
	setAngleSnap(b) { this.state.dpi.setAngleSnap(b); this.schedule('dpi'); }
	setRipple(b) { this.state.dpi.setRippleControl(b); this.schedule('dpi'); }

	/* ---- performance / power / lighting (report 0x05 carries them all) ---- */
	setRate(hz) { this.state.rate = hz; this.schedule('rate', 150); }
	setLightMode(m) { this.state.light.setLightMode(m); this.schedule('light'); }
	setLightColor(rgb) { this.state.light.setRgb(rgb); this.schedule('light'); }
	setBrightness(v) { this.state.light.setBrightnessLevel(v); this.schedule('light'); }
	setLedSpeed(v) { this.state.light.setLedSpeed(v); this.schedule('light'); }
	setSleep(min) { this.state.light.setSleep(min); this.schedule('light'); }
	setDeepSleep(min) { this.state.light.setDeepSleep(min); this.schedule('light'); }
	setKeyResponse(ms) { this.state.light.setKeyResponse(ms); this.schedule('light'); }

	/* ---- buttons ---- */
	setButton(slot, action, mods = 0, key = 0) { this.state.slots[slot] = [action, mods, key]; this.schedule('buttons', 100); }
	resetButtons() { for (let n = 1; n <= 18; n++) this.state.slots[n] = defaultSlot(n); this.schedule('buttons', 50); }

	/* ---- macros: macro id == write slot of the button it is bound to ---- */
	async writeMacro(slot, macro) {
		const b = new MacroBuilder({
			id: slot, type: macro.type ?? MacroType.FIXED_LOOP, macroGunRGB: { r: 0, g: 0, b: 0 },
			loopTimes: Math.max(1, Math.min(255, macro.loops ?? 1)), name: (macro.name || 'macro').slice(0, 20),
		});
		for (const a of macro.actions) {
			b.setAction(new MacroAction({
				direction: a.down ? MacroActionDirection.Pressed : MacroActionDirection.Release,
				button: a.code, delay: Math.max(10, Math.min(50000, Math.round(a.delay / 10) * 10)),
			}));
		}
		await this.send((d) => d.setMacro(b), t('макрос'));
		this.state.slots[slot] = [FirmwareAction.CUSTOM_MACRO, 0, slot];
		await this.send((d) => d.setButtonMapping(buildButtonMapping(this.state.profile, this.state.slots)), t('кнопки'));
		this.emit('state', this.state);
	}

	/* ---- raw firmware events not handled by the library ---- */
	handleRawEvent(d) {
		if (d.length !== 5 || d[0] !== 0x03) return;
		const code = d[2];
		if (code === 0x10 && d[3] >= 1 && d[3] <= 8 && this.state.dpi) { // DPI changed by a mouse button
			this.state.dpi.setCurrentStage(d[3]);
			this.emit('dpi-cycle', { stage: d[3], dpi: this.state.dpi.getDpiValue(d[3]), color: this.state.dpi.getRGB(d[3]), count: this.stageCount() });
		} else if (code === 0x30) { // button bound to "launch program"
			const slot = LAUNCH_INDEX_TO_SLOT[d[3]];
			if (slot) this.emit('launch', { slot, pressed: d[4] === 0x00 });
		} else if (code === 0x80 && d[3] < 5) {
			this.emit('profile-osd', { profile: d[3] + 1 });
		}
	}

	/* ---- experimental (protocol fields the PAW3311 may ignore) ---- */
	setMotionSync(b) { this.state.dpi.setMotionSync(b); this.schedule('dpi'); }
	setLod(v) { this.state.dpi.setLiftOffDistance(v); this.schedule('dpi'); }

	/** Read-only probe of report 0x0B (device version); the format is not documented, so it returns raw bytes. */
	async readVersionRaw() {
		const buf = await this.read(ReportId.DEVICE_VERSION, ReportReadLength.DEVICE_VERSION, 0x01);
		return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join(' ');
	}

	/* ---- export / import of the current profile ---- */
	exportProfile() {
		const s = this.state; const d = s.dpi; const L = s.light;
		return {
			format: 'attackshark-control/x11-profile', version: 1, profile: s.profile,
			dpi: { stages: this.stageCount(), current: d.getCurrentStage(), values: d.getDpiValues().slice(0, 6), colors: d.getDpiColors().slice(0, 6),
				indicator: (() => { try { return d.getDPIChangeIndication(); } catch { return 2; } })(), angleSnap: d.getAngleSnap(), ripple: d.getRippleControl() },
			rate: s.rate,
			light: { mode: L.lightMode, rgb: L.rgb, brightness: L.brightnessLevel, speed: L.ledSpeed, sleep: L.sleepTime, deepSleep: L.deepSleepTime, keyResponse: L.keyResponse },
			buttons: Object.fromEntries(Object.entries(s.slots).map(([k, v]) => [k, v])),
		};
	}

	async importProfile(o) {
		if (o?.format !== 'attackshark-control/x11-profile') throw new Error(t('Это не файл профиля AttackShark Control Center'));
		const s = this.state; const d = s.dpi; const L = s.light;
		d.setActiveStages((1 << Math.max(1, Math.min(6, o.dpi.stages))) - 1);
		o.dpi.values.forEach((v, i) => v && d.setDpiValue(i + 1, v));
		o.dpi.colors.forEach((c, i) => c && d.setRGB(i + 1, c));
		d.setCurrentStage(Math.min(o.dpi.current, o.dpi.stages)); d.setDPIChangeIndication(o.dpi.indicator ?? 2);
		d.setAngleSnap(!!o.dpi.angleSnap); d.setRippleControl(!!o.dpi.ripple);
		s.rate = [125, 250, 500, 1000].includes(o.rate) ? o.rate : 1000;
		L.setLightMode(o.light.mode); L.setRgb(o.light.rgb); L.setBrightnessLevel(o.light.brightness); L.setLedSpeed(o.light.speed);
		L.setSleep(o.light.sleep); L.setDeepSleep(o.light.deepSleep); L.setKeyResponse(o.light.keyResponse);
		for (const [k, v] of Object.entries(o.buttons ?? {})) if (Array.isArray(v) && v.length === 3) s.slots[Number(k)] = v.map(Number);
		this.emit('state', s);
		for (const k of ['dpi', 'light', 'rate', 'buttons']) await this.flush(k);
	}

	/* ---- profiles ---- */
	async switchProfile(p) {
		for (const k of [...this.timers.keys()]) { clearTimeout(this.timers.get(k)); await this.flush(k); }
		await this.send((d) => d.setProfileSettings({ currentProfileId: p, maxProfileCount: this.state.profileCount }), t('профиль'));
		await this.loadProfile(p);
	}

	async resetProfile() {
		const p = this.state.profile;
		this.state.dpi = new DpiBuilder({ profileId: p });
		this.state.light = new LightingSettingsBuilder({ profileId: p, lightMode: 1, rgb: { r: 0, g: 255, b: 0 } });
		this.state.rate = 1000;
		for (let n = 1; n <= 18; n++) this.state.slots[n] = defaultSlot(n);
		this.emit('state', this.state);
		for (const k of ['dpi', 'light', 'rate', 'buttons']) await this.flush(k);
	}
}

// event 0x30 button index → write slot (docs/messages/launch-program.md)
const LAUNCH_INDEX_TO_SLOT = { 0x01: 1, 0x02: 2, 0x03: 3, 0x08: 6, 0x05: 7, 0x06: 8, 0x12: 17, 0x11: 18 };

/* Helpers for macro recording */
export const MOUSE_CODES = { 0: 0xf1, 2: 0xf2, 1: 0xf3, 3: 0xf4, 4: 0xf5 };
export const MOUSE_CODE_NAMES = { 0xf1: t('ЛКМ'), 0xf2: t('ПКМ'), 0xf3: t('Колесо'), 0xf4: t('Назад'), 0xf5: t('Вперёд') };
export { keyboardKeypadPage };
