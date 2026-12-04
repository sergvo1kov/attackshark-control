// AttackShark Control — keyboard (Attack Shark X68HE) pages.
import { SharkKeyboard, KB_LIGHT_MODES, KB_RATES, KEY_MODE, hidLabel } from './lib/keyboard.js';
import { codeToUsage, modsFromEvent, comboLabel, isModifierCode } from './lib/keys.js';
import { attachFx } from './lib/kb-fx.js';

export const kb = new SharkKeyboard();

export function initKeyboard(ctx) {
	const { $, $$, h, esc, seg, toggle, range, card, row, toast, openSheet, store, RENDER, rerender, go, setAccent, PRESETS, hex, fromHex, ICON } = ctx;
	const ready = () => !!(kb.state.connected && kb.state.mag && kb.state.led);
	const mm = (v, d = 2) => `${Number(v).toFixed(d).replace('.', ',')} мм`;
	const minStep = () => (kb.state.step >= 100 ? 0.01 : 0.1);
	let selection = new Set();
	let liveUnsub = null;

	/* ------------------------- keyboard drawing ------------------------- */
	function board({ select = false, onKey, sub, cls = '', live = false } = {}) {
		const keys = kb.state.keys;
		const W = Math.max(...keys.map((k) => k.x + k.w)); const H = 5;
		const el = h(`<div class="kbd-board ${cls}" style="--cols:${W};--rows:${H}"></div>`);
		const L = kb.state.led; const ledOn = L && L.mode !== 0 && L.bright > 0;
		const glow = (k) => (!ledOn ? 'transparent' : L.dazzle ? `hsl(${Math.round((k.x / W) * 300 + k.y * 18)}, 95%, 60%)` : hex(L.rgb));
		for (const k of keys) {
			const cap = h(`<button class="kcap" data-pos="${k.pos}" style="--x:${k.x};--y:${k.y};--w:${k.w};--kled:${glow(k)}"><span class="kl">${esc(labelFor(k))}</span>${sub ? `<span class="ks">${sub(k) ?? ''}</span>` : ''}<i class="kfill"></i></button>`);
			if (select && selection.has(k.pos)) cap.classList.add('sel');
			cap.onclick = (e) => onKey?.(k, cap, e);
			el.appendChild(cap);
		}
		if (live) {
			const caps = new Map($$('.kcap', el).map((c) => [Number(c.dataset.pos), c]));
			const onT = (e) => { const c = caps.get(e.detail.pos); if (c) { const d = Math.min(1, e.detail.mm / 3.6); c.style.setProperty('--d', d.toFixed(3)); c.classList.toggle('down', d > 0.03); } };
			kb.addEventListener('travel', onT);
			liveUnsub?.(); liveUnsub = () => kb.removeEventListener('travel', onT);
			kb.setStream(true);
		}
		const caseEl = h(`<div class="kbd-case k-${store.get('kbColor', 'dark')} ${ledOn ? 'lit' : ''}"></div>`);
		caseEl.style.setProperty('--ledA', ledOn ? (0.35 + L.bright * 0.15).toFixed(2) : 0);
		caseEl.appendChild(el);
		return caseEl;
	}
	const labelFor = (k) => {
		const e = kb.state.keymap.slice(k.pos * 4, k.pos * 4 + 4);
		const d = kb.defaultEntry(k.pos);
		if (e.length === 4 && e.join() !== d.join()) return entryLabel(e);
		return k.label || ' ';
	};
	function stopLive() { liveUnsub?.(); liveUnsub = null; kb.setStream(false); }

	/* -------------------------------- pages -------------------------------- */
	RENDER['kb-home'] = (el) => {
		if (!ready()) { el.innerHTML = ''; return; }
		const s = kb.state;
		el.innerHTML = `<div class="page-head"><div><h1>Клавиатура</h1><p>Нажимайте клавиши: подсветка показывает, насколько глубоко утоплен каждый свитч. Данные идут прямо с датчиков Холла.</p></div></div>
		<div class="stagger grid">
			<div class="glass lit card kb-hero"></div>
			<div class="grid g3">
				<div class="glass lit stat click" data-go="kb-trigger"><div class="kicker">Срабатывание WASD</div><div class="v num" id="kbAct"></div><div class="hint" id="kbRt"></div></div>
				<div class="glass lit stat click" data-go="kb-settings"><div class="kicker">Частота опроса</div><div class="v num">${s.rate >= 1000 ? s.rate / 1000 + '<small>кГц</small>' : s.rate + '<small>Гц</small>'}</div><div class="hint">Профиль ${s.profile + 1}</div></div>
				<div class="glass lit stat click" data-go="kb-snap"><div class="kicker">Snap Tap</div><div class="v">${kb.snapPairs().length || 'нет'}<small>${kb.snapPairs().length ? 'пар' : ''}</small></div><div class="hint">${kb.snapPairs().map(([a, b]) => esc(keyName(a)) + '↔' + esc(keyName(b))).join(', ') || 'Не настроен'}</div></div>
			</div>
		</div>`;
		const hero = $('.kb-hero', el);
		hero.appendChild(h(`<div class="card-row" style="border:0;margin:0 0 14px;padding:0"><div><div class="kicker">Attack Shark</div><div style="font:700 26px 'Inter Display','Inter'">X68HE</div></div>
			<div class="chips" style="margin:0"><span class="chip">${ICON.cable}<b>Кабель USB</b></span><span class="chip">Прошивка <b class="num">${(s.version >> 8).toString(16)}.${(s.version & 255).toString(16).padStart(2, '0')}</b></span><span class="chip">ID <b class="num">${s.devId}</b></span>${s.demo ? '<span class="chip"><b>Демо</b></span>' : ''}</div></div>`));
		hero.appendChild(board({ live: true, cls: 'big' }));
		if (!s.known) hero.appendChild(h(`<div class="note" style="margin-top:12px"><span>⚠️</span><span>Ревизия клавиатуры (ID ${s.devId}) не знакома программе: раскладка взята от похожей X68HE и может не совпадать.</span></div>`));
		const w = s.keys.find((k) => k.hid === 0x1a);
		if (w) { const i = kb.keyInfo(w.pos); $('#kbAct', el).innerHTML = `${i.travel.toFixed(2).replace('.', ',')}<small>мм</small>`; $('#kbRt', el).textContent = i.rt ? `Rapid Trigger ${mm(i.rtPress)} / ${mm(i.rtLift)}` : 'Rapid Trigger выключен'; }
		$$('[data-go]', el).forEach((x) => (x.onclick = () => go(x.dataset.go)));
	};
	const keyName = (pos) => { const k = kb.state.keys.find((x) => x.pos === pos); return k ? (k.label || 'Пробел') : `#${pos}`; };

	RENDER['kb-trigger'] = (el) => {
		if (!ready()) { el.innerHTML = ''; return; }
		const s = kb.state;
		el.innerHTML = `<div class="page-head"><div><h1>Срабатывание</h1><p>Выберите клавиши и задайте глубину срабатывания и Rapid Trigger. Подпись на клавише показывает точку срабатывания.</p></div></div>
			<div class="stagger grid"><div class="glass lit card kb-sel-card"></div><div class="glass lit card kb-panel"></div></div>`;
		const top = $('.kb-sel-card', el);
		const tools = h(`<div class="card-row" style="border:0;padding:0;margin:0 0 14px"><div><div class="label" id="selInfo"></div><div class="hint">Нажмите на клавиши, чтобы выделить их. Нажатия на настоящей клавиатуре видны вживую.</div></div><div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end"></div></div>`);
		const tb = tools.lastElementChild;
		const allKeys = () => s.keys.map((k) => k.pos);
		const preset = (n, list) => { const b = h(`<button class="btn ghost sm">${n}</button>`); b.onclick = () => { selection = new Set(list()); redraw(); }; tb.appendChild(b); };
		preset('Все', allKeys);
		preset('WASD', () => s.keys.filter((k) => [0x1a, 0x04, 0x16, 0x07].includes(k.hid)).map((k) => k.pos));
		preset('Буквы', () => s.keys.filter((k) => k.hid >= 0x04 && k.hid <= 0x1d).map((k) => k.pos));
		preset('Сбросить', () => []);
		top.appendChild(tools);
		const holder = h('<div></div>'); top.appendChild(holder);
		const redraw = () => {
			holder.innerHTML = '';
			holder.appendChild(board({
				select: true, live: true,
				sub: (k) => { const i = kb.keyInfo(k.pos); return `${i.travel.toFixed(i.travel < 1 ? 2 : 1).replace('.', ',')}${i.rt ? ' ⚡' : ''}`; },
				onKey: (k, cap) => { selection.has(k.pos) ? selection.delete(k.pos) : selection.add(k.pos); cap.classList.toggle('sel'); panel(); },
			}));
			panel();
		};
		const pane = $('.kb-panel', el);
		const panel = () => {
			const sel = [...selection];
			$('#selInfo', el).textContent = sel.length ? `Выбрано клавиш: ${sel.length}` : 'Клавиши не выбраны';
			pane.innerHTML = '';
			if (!sel.length) { pane.appendChild(h('<div class="empty" style="padding:30px">Выберите одну или несколько клавиш выше</div>')); return; }
			const i = kb.keyInfo(sel[0]);
			const ms = minStep();
			pane.appendChild(h(`<h3>Настройка ${sel.length === 1 ? `клавиши «${esc(keyName(sel[0]))}»` : `${sel.length} клавиш`}</h3>`));
			const quick = h('<div style="display:flex;gap:8px;margin:4px 0 6px;flex-wrap:wrap"></div>');
			for (const [n, p] of [['Киберспорт', { travel: 0.3, rt: true, rtPress: 0.1, rtLift: 0.1 }], ['Игры', { travel: 0.8, rt: true, rtPress: 0.25, rtLift: 0.25 }], ['Печать', { travel: 1.6, rt: false }]]) {
				const b = h(`<button class="btn ghost sm">${n}</button>`); b.onclick = () => { kb.setKeys(sel, p); redraw(); }; quick.appendChild(b);
			}
			pane.appendChild(quick);
			const set = (patch) => { kb.setKeys(sel, patch); };
			pane.appendChild(row('Точка срабатывания', 'Насколько нужно нажать клавишу, чтобы она сработала', range({ min: 0.1, max: 3.4, step: ms, value: i.travel, fmt: (v) => v.toFixed(2).replace('.', ','), unit: ' мм', onChange: (v) => { set({ travel: v }); redraw(); } })));
			pane.appendChild(row('Точка отпускания', 'Когда Rapid Trigger выключен: на какой высоте клавиша отпускается', range({ min: 0.1, max: 3.4, step: ms, value: i.lift, fmt: (v) => v.toFixed(2).replace('.', ','), unit: ' мм', onChange: (v) => set({ lift: v }) })));
			pane.appendChild(row('Rapid Trigger', 'Клавиша срабатывает и сбрасывается при малейшем движении вниз или вверх, в любой точке хода', toggle(i.rt, (v) => { set({ rt: v }); redraw(); })));
			if (i.rt) {
				pane.appendChild(row('Чувствительность нажатия', 'Сколько пройти вниз, чтобы снова сработать', range({ min: ms, max: 2, step: ms, value: Math.max(ms, i.rtPress), fmt: (v) => v.toFixed(2).replace('.', ','), unit: ' мм', onChange: (v) => set({ rtPress: v }) })));
				pane.appendChild(row('Чувствительность отпускания', 'Сколько пройти вверх, чтобы отпустить', range({ min: ms, max: 2, step: ms, value: Math.max(ms, i.rtLift), fmt: (v) => v.toFixed(2).replace('.', ','), unit: ' мм', onChange: (v) => set({ rtLift: v }) })));
			}
			pane.appendChild(row('Нижняя мёртвая зона', 'Игнорировать последний участок хода у дна', range({ min: 0, max: 1, step: ms, value: i.deadzone, fmt: (v) => v.toFixed(2).replace('.', ','), unit: ' мм', onChange: (v) => set({ deadzone: v }) })));
			if (i.topDeadzone != null) pane.appendChild(row('Верхняя мёртвая зона', 'Защита от срабатывания от лёгкого касания', range({ min: 0, max: 1, step: ms, value: i.topDeadzone, fmt: (v) => v.toFixed(2).replace('.', ','), unit: ' мм', onChange: (v) => set({ topDeadzone: v }) })));
			const modes = sel.map((p) => kb.keyInfo(p).mode).filter((m) => m === KEY_MODE.DKS || m === KEY_MODE.MT || m === KEY_MODE.TGL_HOLD || m === KEY_MODE.TGL_DOTS);
			if (modes.length) pane.appendChild(h(`<div class="note" style="margin-top:12px"><span>ℹ️</span><span>На части выбранных клавиш настроены DKS, Mod-Tap или Toggle из официальной программы. Эти режимы сохраняются, меняются только значения выше.</span></div>`));
			$$('.card-row > .range-row', pane).forEach((r) => (r.style.flex = '0 0 46%'));
		};
		redraw();
	};

	RENDER['kb-snap'] = (el) => {
		if (!ready()) { el.innerHTML = ''; return; }
		el.innerHTML = `<div class="page-head"><div><h1>Snap Tap</h1><p>Две клавиши из пары никогда не нажаты одновременно: срабатывает та, что нажата последней. Например, A и D для мгновенной смены стрейфа.</p></div></div>
			<div class="stagger grid"><div class="glass lit card snap-list"></div><div class="glass lit card snap-pick"></div>
			<div class="note"><span>⚠️</span><span>Snap Tap и похожие функции запрещены в некоторых соревновательных играх: например, в Counter-Strike 2 Valve не разрешает их на официальных серверах. Проверьте правила своей игры.</span></div></div>`;
		const list = $('.snap-list', el);
		const draw = () => {
			list.innerHTML = '<h3>Пары</h3>';
			const pairs = kb.snapPairs();
			if (!pairs.length) list.appendChild(h('<div class="empty">Пар пока нет</div>'));
			pairs.forEach(([a, b]) => {
				const r = h(`<div class="btn-row" style="grid-template-columns:1fr auto 34px;cursor:default"><span><span class="kbd" style="height:32px">${esc(keyName(a))}</span> ⇄ <span class="kbd" style="height:32px">${esc(keyName(b))}</span></span><span class="hint" style="margin:0">последнее нажатие</span><button class="icon-btn">${ICON.trash}</button></div>`);
				r.lastElementChild.onclick = () => { kb.setSnapPair(a, b, false); draw(); pick(); };
				list.appendChild(r);
			});
			const qs = h('<div style="display:flex;gap:8px;margin-top:12px"></div>');
			for (const [n, x, y] of [['A ⇄ D', 0x04, 0x07], ['W ⇄ S', 0x1a, 0x16]]) {
				const b = h(`<button class="btn ghost sm">${ICON.plus}${n}</button>`);
				b.onclick = () => { const ka = kb.state.keys.find((k) => k.hid === x); const kb2 = kb.state.keys.find((k) => k.hid === y); if (ka && kb2) { kb.setSnapPair(ka.pos, kb2.pos, true); draw(); pick(); toast(`Snap Tap: ${n}`); } };
				qs.appendChild(b);
			}
			list.appendChild(qs);
		};
		let first = null;
		const pick = () => {
			const p = $('.snap-pick', el); p.innerHTML = `<h3>Своя пара</h3><p class="sub">${first == null ? 'Нажмите на первую клавишу' : `Первая: «${esc(keyName(first))}». Теперь выберите вторую`}</p>`;
			const inPair = new Set(kb.snapPairs().flat());
			p.appendChild(board({
				sub: (k) => (inPair.has(k.pos) ? 'snap' : ''),
				onKey: (k) => {
					if (first == null) { first = k.pos; pick(); return; }
					if (k.pos !== first) { kb.setSnapPair(first, k.pos, true); toast(`Snap Tap: ${keyName(first)} ⇄ ${keyName(k.pos)}`); }
					first = null; draw(); pick();
				},
			}));
			if (first != null) $(`.kcap[data-pos="${first}"]`, p)?.classList.add('sel');
		};
		draw(); pick();
	};

	/* ------------------------------- remap ------------------------------- */
	const MEDIA = [
		['Громче', [3, 0, 0xe9, 0]], ['Тише', [3, 0, 0xea, 0]], ['Без звука', [3, 0, 0xe2, 0]], ['Пауза / воспр.', [3, 0, 0xcd, 0]],
		['Следующий трек', [3, 0, 0xb5, 0]], ['Предыдущий трек', [3, 0, 0xb6, 0]], ['Стоп', [3, 0, 0xb7, 0]], ['Калькулятор', [3, 0, 0x92, 1]],
		['Браузер', [3, 0, 0x23, 2]], ['Почта', [3, 0, 0x8a, 1]], ['Этот компьютер', [3, 0, 0x94, 1]], ['Яркость +', [3, 0, 0x6f, 0]], ['Яркость −', [3, 0, 0x70, 0]],
	];
	function entryLabel(e) {
		if (e.every((x) => x === 0)) return '⊘';
		if (e[0] === 0) return comboLabel(e[1], e[2]).replace('Ctrl + ', '⌃').replace('Shift + ', '⇧').replace('Alt + ', '⌥').replace('Win + ', '⊞');
		const m = MEDIA.find(([, v]) => v.join() === e.join());
		if (m) return m[0];
		return '★';
	}
	RENDER['kb-remap'] = (el) => {
		if (!ready()) { el.innerHTML = ''; return; }
		el.innerHTML = `<div class="page-head"><div><h1>Переназначение</h1><p>Нажмите на клавишу, чтобы назначить ей другую клавишу, сочетание или медиа-функцию. Изменения хранятся в памяти клавиатуры для профиля ${kb.state.profile + 1}.</p></div></div><div class="stagger grid"><div class="glass lit card remap-card"></div></div>`;
		const c = $('.remap-card', el);
		const draw = () => {
			c.innerHTML = '';
			c.appendChild(board({
				sub: (k) => { const e = kb.state.keymap.slice(k.pos * 4, k.pos * 4 + 4); return e.join() !== kb.defaultEntry(k.pos).join() ? `<b style="color:var(--accent)">изменено</b>` : ''; },
				onKey: (k) => picker(k, draw),
			}));
		};
		draw();
	};
	function picker(k, redraw) {
		let mods = 0; let key = 0;
		const body = h(`<div class="grid" style="gap:14px">
			<div class="capture" tabindex="0"><div class="hint" style="margin:0">Нажмите клавишу или сочетание для «${esc(k.label || 'Пробел')}»</div><div class="combo"><span class="hint">…</span></div></div>
			<div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn primary" data-a="ok" disabled>Назначить</button><button class="btn ghost" data-a="off">Отключить клавишу</button><button class="btn ghost" data-a="reset">Вернуть как было</button></div>
			<div class="kicker">Медиа и система</div><div class="actions-grid"></div></div>`);
		const cap = $('.capture', body); const ok = $('[data-a="ok"]', body);
		cap.addEventListener('keydown', (e) => {
			e.preventDefault(); e.stopPropagation();
			mods = modsFromEvent(e);
			if (!isModifierCode(e.code)) { const u = codeToUsage(e.code); if (u) key = u; } else key = 0;
			$('.combo', cap).innerHTML = comboLabel(mods, key).split(' + ').map((p) => `<span class="kbd">${esc(p)}</span>`).join('');
			ok.disabled = !key;
		});
		const apply = async (entry, what) => {
			close();
			try { await kb.setKeyEntry(k.pos, entry); toast(`${k.label || 'Пробел'} → ${what}`); redraw(); } catch (e) { toast('Не удалось записать: ' + (e?.message ?? e), true); }
		};
		ok.onclick = () => apply([0, mods, key, 0], comboLabel(mods, key));
		$('[data-a="off"]', body).onclick = () => apply([0, 0, 0, 0], 'отключена');
		$('[data-a="reset"]', body).onclick = () => apply(kb.defaultEntry(k.pos), 'как было');
		const grid = $('.actions-grid', body);
		for (const [n, v] of MEDIA) { const b = h(`<button class="action"><span>${n}</span></button>`); b.onclick = () => apply(v, n); grid.appendChild(b); }
		const close = openSheet(`Клавиша «${esc(k.label || 'Пробел')}»`, body);
		setTimeout(() => cap.focus(), 60);
	}

	/* ------------------------------- light ------------------------------- */
	RENDER['kb-light'] = (el) => {
		if (!ready()) { el.innerHTML = ''; return; }
		const L = kb.state.led;
		el.innerHTML = `<div class="page-head"><div><h1>Подсветка</h1><p>Эффекты, цвет, яркость и скорость подсветки клавиатуры.</p></div></div><div class="stagger grid"></div>`;
		const g = $('.grid', el);
		const mc = card(`<h3>Эффект</h3><div class="modes kbmodes"></div>`);
		for (const [v, n] of KB_LIGHT_MODES) {
			const b = h(`<button class="mode fxmode ${L.mode === v ? 'sel' : ''}" style="--lc:${hex(L.rgb)}"><canvas class="fxc"></canvas><span class="nm">${n}</span></button>`);
			attachFx($('canvas', b), v, () => kb.state.led ?? L);
			b.onclick = () => { kb.setLight({ mode: v }); RENDER['kb-light'](el); el.classList.remove('enter'); };
			$('.modes', mc).appendChild(b);
		}
		g.appendChild(mc);
		const cc = card(`<h3>Цвет</h3>`);
		cc.appendChild(row('Радужные цвета', 'Эффект переливается всеми цветами вместо одного', toggle(L.dazzle, (v) => { kb.setLight({ dazzle: v }); RENDER['kb-light'](el); el.classList.remove('enter'); })));
		const sw = h('<div class="swatches" style="margin-top:14px"></div>');
		for (const c of PRESETS) { const b = h(`<button class="swatch ${c === hex(L.rgb) ? 'sel' : ''}" style="--c:${c}"></button>`); b.onclick = () => { kb.setLight({ rgb: fromHex(c), dazzle: false }); RENDER['kb-light'](el); el.classList.remove('enter'); }; sw.appendChild(b); }
		const cus = h(`<button class="swatch custom" title="Свой цвет"></button>`);
		cus.onclick = () => { const n = $('#nativeColor'); n.value = hex(L.rgb); n.oninput = () => kb.setLight({ rgb: fromHex(n.value), dazzle: false }); n.click(); };
		sw.appendChild(cus); if (L.dazzle) sw.style.opacity = 0.5; cc.appendChild(sw);
		cc.appendChild(row('Подстраивать под мышь', 'Цвет клавиатуры повторяет цвет текущей ступени DPI мыши', toggle(store.get('kbFollowMouse', false), (v) => store.set('kbFollowMouse', v))));
		g.appendChild(cc);
		const bc = card(`<h3>Яркость и скорость</h3>`);
		bc.appendChild(row('Яркость', '', seg([0, 1, 2, 3, 4].map((v) => ({ v, label: v === 0 ? 'Выкл' : String(v) })), L.bright, (v) => kb.setLight({ bright: v }), 'accent')));
		bc.appendChild(row('Скорость эффекта', '', seg([0, 1, 2, 3, 4].map((v) => ({ v, label: ['Очень медл.', 'Медленно', 'Норма', 'Быстро', 'Макс.'][v] })), L.speed, (v) => kb.setLight({ speed: v }))));
		g.appendChild(bc);
	};

	/* ------------------------------ settings ------------------------------ */
	RENDER['kb-settings'] = (el) => {
		if (!ready()) { el.innerHTML = ''; return; }
		const s = kb.state; const o = s.opt;
		el.innerHTML = `<div class="page-head"><div><h1>Параметры</h1><p>Частота опроса, профили и поведение клавиатуры.</p></div></div><div class="stagger grid"></div>`;
		const g = $('.grid', el);
		const pr = card(`<h3>Частота опроса</h3><p class="sub">8 кГц даёт минимальную задержку (0,125 мс), но заметно нагружает процессор. Для большинства игр хватает 1–2 кГц.</p>`);
		pr.appendChild(seg([...KB_RATES].reverse().map((v) => ({ v, label: v >= 1000 ? `${v / 1000} кГц` : `${v} Гц` })), s.rate, async (v) => { try { await kb.setRate(v); } catch { toast('Не удалось сохранить', true); } }, 'full accent'));
		g.appendChild(pr);
		const bh = card(`<h3>Поведение</h3>`);
		if (o) {
			bh.appendChild(row('Защита от случайных нажатий', 'Игнорирует случайные касания соседних клавиш', toggle(o.antiMistouch, (v) => kb.setOptions({ antiMistouch: v }))));
			bh.appendChild(row('Стабилизация Rapid Trigger', 'Сглаживает дребезг на очень чувствительных настройках RT', seg([0, 25, 50, 75, 100, 125].map((v) => ({ v, label: v ? String(v) : 'Выкл' })), o.rtStab, (v) => kb.setOptions({ rtStab: v }))));
			bh.appendChild(row('WASD ⇄ стрелки', 'Поменять местами WASD и стрелки', toggle(o.wasdSwap, (v) => kb.setOptions({ wasdSwap: v }))));
		}
		g.appendChild(bh);
		const lk = card(`<h3>Внешний вид</h3>`);
		lk.appendChild(row('Цвет клавиатуры', 'Как рисовать X68HE в программе', seg([{ v: 'dark', label: 'Тёмная' }, { v: 'light', label: 'Светлая' }], store.get('kbColor', 'dark'), (v) => store.set('kbColor', v))));
		g.appendChild(lk);
		const pc = card(`<h3>Профили клавиатуры</h3><p class="sub">У каждого профиля свои срабатывание, раскладка и подсветка.</p>`);
		pc.appendChild(seg([0, 1, 2, 3].map((v) => ({ v, label: `Профиль ${v + 1}` })), s.profile, async (v) => { try { await kb.setProfile(v); toast(`Профиль клавиатуры ${v + 1}`); } catch { toast('Не удалось переключить', true); } }, 'full accent'));
		g.appendChild(pc);
		if (!store.get('kbExperimental', false)) {
			const gate = card(`<h3>Экспериментальные функции <span class="tag-exp">β</span></h3>
				<p class="sub">Прошивка, калибровка датчиков и сброс к заводским настройкам. Эти функции повторяют работу официального драйвера, но не проверены на всех ревизиях X68HE. Возможны неожиданные последствия: сброс настроек, неверное срабатывание клавиш до повторной калибровки, необходимость перепрошивки.</p>`);
			const agree = h(`<label class="consent"><input type="checkbox"><span>Я понимаю риски и соглашаюсь, что изменения вношу на свой страх и риск</span></label>`);
			const on = h(`<button class="btn primary sm" disabled>Включить экспериментальные функции</button>`);
			$('input', agree).onchange = (e) => (on.disabled = !e.target.checked);
			on.onclick = () => { store.set('kbExperimental', true); RENDER['kb-settings'](el); el.classList.remove('enter'); };
			gate.append(agree, h('<div style="height:12px"></div>'), on);
			g.appendChild(gate);
			return;
		}
		const sv = card(`<h3>Экспериментальные функции <span class="tag-exp">β</span></h3><p class="sub">Прошивка, калибровка датчиков и сброс. Делайте это по кабелю и не отключайте клавиатуру во время операций.</p>`);
		const ver = `${(s.version >> 8).toString(16)}.${(s.version & 255).toString(16).padStart(2, '0')}`;
		const fwBtns = h('<div style="display:flex;gap:8px"></div>');
		const chk = h(`<button class="btn ghost sm">${ICON.refresh}Проверить обновление</button>`); const file = h(`<button class="btn ghost sm">Из файла…</button>`);
		chk.onclick = () => firmwareSheet('server'); file.onclick = () => firmwareSheet('file');
		fwBtns.append(chk, file);
		sv.appendChild(row(`Прошивка <span class="num">${ver}</span>`, 'Новые версии берутся с официального сервера Rongyuan для вашей ревизии клавиатуры', fwBtns));
		const cal = h(`<button class="btn ghost sm">Откалибровать…</button>`); cal.onclick = () => calibrationSheet();
		sv.appendChild(row('Калибровка датчиков', 'Если клавиши срабатывают раньше или позже, чем выставлено, или Rapid Trigger ведёт себя странно', cal));
		const rst = h(`<button class="btn danger sm">Сбросить…</button>`);
		rst.onclick = async () => {
			if (!(await ctx.confirmSheet('Сбросить клавиатуру к заводским?', 'Все профили, срабатывание, Snap Tap, переназначения, макросы и подсветка вернутся к заводским. Калибровка датчиков и прошивка не меняются.', 'Сбросить всё', true))) return;
			try { await kb.factoryReset(); toast('Клавиатура сброшена к заводским настройкам'); rerender(); } catch (e) { toast('Не удалось сбросить: ' + (e?.message ?? e), true); }
		};
		sv.appendChild(row('Заводские настройки', 'Сбрасывает все профили клавиатуры', rst));
		const off = h(`<button class="btn ghost sm">Скрыть</button>`);
		off.onclick = () => { store.set('kbExperimental', false); RENDER['kb-settings'](el); el.classList.remove('enter'); };
		sv.appendChild(row('Отозвать согласие', 'Спрятать экспериментальные функции', off));
		g.appendChild(sv);
	};

	/* ------------------------- calibration wizard ------------------------- */
	function calibrationSheet() {
		const s = kb.state; const thr = kb.calibThreshold;
		const done = new Set(); let running = false; let loop = null;
		const body = h(`<div class="grid" style="gap:14px">
			<div class="note"><span>ℹ️</span><span>Калибровка заново измеряет верх и низ хода каждого свитча. После старта <b>нажмите каждую клавишу до упора и отпустите</b>. Клавиша станет зелёной, когда засчитана. Не прерывайте процесс: недокалиброванные клавиши будут срабатывать неправильно.</span></div>
			<div class="cal-board"></div>
			<div class="card-row" style="border:0;margin:0;padding:0"><div class="label" id="calCount">Готово: 0 из ${s.keys.length}</div><div style="display:flex;gap:8px"><button class="btn primary" data-a="start">Начать калибровку</button><button class="btn primary" data-a="finish" hidden disabled>Сохранить</button></div></div></div>`);
		const b = board({ cls: 'cal' }); $('.cal-board', body).appendChild(b);
		const caps = new Map($$('.kcap', b).map((c) => [Number(c.dataset.pos), c]));
		const start = $('[data-a="start"]', body); const fin = $('[data-a="finish"]', body);
		const update = (vals) => {
			for (const k of s.keys) {
				const v = vals[k.pos] ?? 0; const c = caps.get(k.pos);
				if (v >= thr) done.add(k.pos);
				c.style.setProperty('--d', done.has(k.pos) ? 1 : Math.min(1, v / thr).toFixed(3));
				c.classList.toggle('cal-done', done.has(k.pos));
			}
			$('#calCount', body).textContent = `Готово: ${done.size} из ${s.keys.length}`;
			fin.disabled = false;
			if (!armed) fin.textContent = done.size >= s.keys.length ? 'Сохранить калибровку' : 'Сохранить (не все клавиши)';
		};
		start.onclick = async () => {
			start.disabled = true;
			try { await kb.calibStart(); } catch (e) { toast('Клавиатура не приняла команду калибровки', true); start.disabled = false; return; }
			running = true; start.hidden = true; fin.hidden = false;
			(loop = async () => { while (running) { try { update(await kb.calibRead()); } catch {} await new Promise((r) => setTimeout(r, 60)); } })();
		};
		const finish = async () => {
			running = false;
			try { await kb.calibFinish(); toast('Калибровка сохранена'); } catch (e) { toast('Не удалось завершить калибровку: ' + (e?.message ?? e), true); }
		};
		let armed = false;
		fin.onclick = async () => {
			if (done.size < s.keys.length && !armed) {
				armed = true; fin.classList.replace('primary', 'danger');
				fin.textContent = `Точно сохранить? Засчитано ${done.size} из ${s.keys.length}`;
				setTimeout(() => { armed = false; fin.classList.replace('danger', 'primary'); }, 4000);
				return;
			}
			fin.disabled = true; await finish(); close();
		};
		const close = openSheet('Калибровка датчиков', body);
		// closing the sheet mid-calibration must still end calibration mode on the keyboard
		const sheetEl = $('#sheet');
		const obs = new MutationObserver(() => { if (sheetEl.hidden && running) { finish(); obs.disconnect(); } else if (sheetEl.hidden) obs.disconnect(); });
		obs.observe(sheetEl, { attributes: true, attributeFilter: ['hidden'] });
	}

	/* --------------------------- firmware sheet --------------------------- */
	async function firmwareSheet(mode) {
		const body = h(`<div class="grid" style="gap:14px"><div class="fw-status hint" style="margin:0">Проверяем…</div><div class="fw-actions" style="display:flex;gap:10px"></div><div class="fw-progress" hidden><div class="bar-wrap"><i></i></div><div class="hint fw-stage" style="margin-top:8px"></div></div></div>`);
		const status = $('.fw-status', body); const actions = $('.fw-actions', body);
		const close = openSheet('Прошивка клавиатуры', body);
		const cur = `${(kb.state.version >> 8).toString(16)}.${(kb.state.version & 255).toString(16).padStart(2, '0')}`;
		let loaded = null;
		try {
			if (mode === 'server') {
				const info = await kb.fwCheck();
				if (!info) { status.innerHTML = `Сервер не знает прошивок для этой ревизии (ID ${kb.state.devId}). Установлена версия ${cur}.`; return; }
				if (!info.newer) { status.innerHTML = `У вас последняя версия <b>${cur}</b>.`; const again = h(`<button class="btn ghost sm">Всё равно перепрошить ${info.label}</button>`); again.onclick = async () => { loaded = await kb.fwDownload(info); ready(`версия ${info.label} с сервера`); }; actions.appendChild(again); return; }
				status.innerHTML = `Доступна версия <b>${info.label}</b> (сейчас ${cur}). Скачиваем…`;
				loaded = await kb.fwDownload(info); ready(`версия ${info.label} с сервера`);
			} else {
				loaded = await kb.fwPickFile(); if (!loaded) { close(); return; }
				ready(`файл ${loaded.source}`);
			}
		} catch (e) { status.innerHTML = `<span style="color:#ff8a95">${esc(String(e?.message ?? e))}</span>`; }

		function ready(src) {
			status.innerHTML = `Готово к прошивке: ${esc(src)}, ${(loaded.size / 1024).toFixed(0)} КБ.<br><br><b>Во время прошивки не отключайте клавиатуру и не закрывайте программу.</b> Клавиатура перезагрузится в режим загрузчика, примерно на минуту она перестанет печатать. Если что-то пойдёт не так, клавиатуру можно восстановить повторной прошивкой отсюда же.${mode === 'file' ? '<br><br><span style="color:#ffd166">Шейте только файл именно для X68HE этой ревизии. Чужая прошивка может сделать клавиатуру неработоспособной до повторной прошивки.</span>' : ''}`;
			actions.innerHTML = '';
			const go = h(`<button class="btn primary">Прошить</button>`);
			go.onclick = () => flash(go);
			actions.appendChild(go);
		}
		async function flash(btn) {
			btn.disabled = true; actions.hidden = true;
			const pr = $('.fw-progress', body); pr.hidden = false;
			const bar = $('.bar-wrap i', pr); const st = $('.fw-stage', pr);
			const names = { boot: 'Перезагрузка в загрузчик…', write: 'Запись прошивки…', verify: 'Проверка…' };
			kbFlashing = true;
			try {
				await kb.fwFlash((p) => { bar.style.width = `${Math.round(p.progress * 100)}%`; st.textContent = `${names[p.stage] ?? ''} ${Math.round(p.progress * 100)}%`; });
				status.innerHTML = '<b style="color:#3dffa8">Прошивка завершена.</b> Клавиатура перезагружается и через несколько секунд подключится снова.';
				pr.hidden = true; toast('Клавиатура прошита');
			} catch (e) {
				status.innerHTML = `<span style="color:#ff8a95">Ошибка: ${esc(String(e?.message ?? e))}</span><br>Не отключайте клавиатуру. Если она не печатает, откройте этот раздел снова: программа увидит загрузчик и предложит восстановление.`;
				pr.hidden = true;
			} finally { kbFlashing = false; ctx.afterFlash?.(); }
		}
	}
	let kbFlashing = false;
	ctx.isFlashing = () => kbFlashing;

	/** Shown on the offline screen when the board sits in its bootloader. */
	ctx.recoverySheet = async () => {
		const body = h(`<div class="grid" style="gap:14px"><div class="note"><span>🛟</span><span>Клавиатура находится в режиме загрузчика (например, после прерванной прошивки). Прошейте её, чтобы она снова заработала.</span></div><div class="fw-actions" style="display:flex;gap:10px;flex-wrap:wrap"></div><div class="hint fw-st" style="margin:0"></div><div class="fw-progress" hidden><div class="bar-wrap"><i></i></div></div></div>`);
		const acts = $('.fw-actions', body); const st = $('.fw-st', body);
		const lastId = store.get('kbLastDevId', 0);
		const doFlash = async () => {
			acts.hidden = true; const pr = $('.fw-progress', body); pr.hidden = false;
			try { kbFlashing = true; await kb.fwFlash((p) => { $('.bar-wrap i', pr).style.width = `${Math.round(p.progress * 100)}%`; }); st.innerHTML = '<b style="color:#3dffa8">Готово, клавиатура перезагружается.</b>'; }
			catch (e) { st.textContent = 'Ошибка: ' + (e?.message ?? e); acts.hidden = false; } finally { kbFlashing = false; pr.hidden = true; ctx.afterFlash?.(); }
		};
		if (lastId) {
			const b = h(`<button class="btn primary">Скачать прошивку для ID ${lastId}</button>`);
			b.onclick = async () => { try { st.textContent = 'Скачиваем…'; const info = await globalThis.__TAURI__.core.invoke('kb_fw_check', { devId: lastId }); if (!info) { st.textContent = 'Сервер не нашёл прошивку'; return; } await kb.fwDownload(info); await doFlash(); } catch (e) { st.textContent = String(e?.message ?? e); } };
			acts.appendChild(b);
		}
		const f = h(`<button class="btn ghost">Прошить из файла…</button>`);
		f.onclick = async () => { const l = await kb.fwPickFile(); if (l) await doFlash(); };
		acts.appendChild(f);
		openSheet('Восстановление клавиатуры', body);
	};

	/* ------------------------------ lifecycle ------------------------------ */
	ctx.onPageLeave = (from, to) => { if (from?.startsWith('kb-') && !['kb-home', 'kb-trigger'].includes(to)) stopLive(); };
	kb.addEventListener('state', () => { if (kb.state.devId && !kb.state.demo) store.set('kbLastDevId', kb.state.devId); if (kb.state.led && ctx.device() === 'kb') setAccent(kb.state.led.dazzle ? { r: 124, g: 92, b: 255 } : kb.state.led.rgb); if (ctx.page().startsWith('kb-')) rerender(); });
	return { kb, stopLive };
}
