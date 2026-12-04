import { t } from './lib/i18n.js';
// On-screen display shown over games when the DPI stage or profile changes on the mouse.
const T = globalThis.__TAURI__;
const el = document.getElementById('osd');
let hideTimer;
const fmt = (n) => n.toLocaleString('ru-RU');
const css = (c) => `rgb(${c.r}, ${c.g}, ${c.b})`;

function render(p) {
	if (p.kind === 'dpi') {
		el.innerHTML = `<div class="pill" style="--c:${css(p.color)}"><div class="orb"></div><div>
			<div class="big">${fmt(p.dpi)}<small>DPI</small></div>
			<div class="dots">${Array.from({ length: p.count }, (_, i) => `<i class="${i + 1 === p.stage ? 'on' : ''}"></i>`).join('')}</div></div></div>`;
	} else if (p.kind === 'profile') {
		el.innerHTML = `<div class="pill" style="--c:${p.color ? css(p.color) : '#8f7bff'}"><div class="orb"></div><div>
			<div class="big">${t('Профиль {0}', p.profile)}</div><div class="sub">${p.text ?? 'Attack Shark X11'}</div></div></div>`;
	} else {
		el.innerHTML = `<div class="pill" style="--c:${p.color ? css(p.color) : '#3dffa8'}"><div class="orb"></div><div>
			<div class="big" style="font-size:22px">${p.title ?? ''}</div><div class="sub">${p.text ?? ''}</div></div></div>`;
	}
	el.className = ''; void el.offsetWidth; el.className = 'show';
	clearTimeout(hideTimer);
	hideTimer = setTimeout(() => {
		el.className = 'hide';
		setTimeout(() => T?.core.invoke('osd_hide'), 320);
	}, p.duration ?? 1400);
}

if (T) T.event.listen('osd', (e) => render(e.payload));
else render({ kind: 'dpi', dpi: 1600, stage: 2, count: 6, color: { r: 0, g: 255, b: 120 }, duration: 1e9 });
