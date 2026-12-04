// AttackShark Control Center — translations. Russian strings are the keys; other languages map them.
import en from '../lang/en.js';
import uk from '../lang/uk.js';
import es from '../lang/es.js';
import it from '../lang/it.js';
import de from '../lang/de.js';
import fr from '../lang/fr.js';
import pl from '../lang/pl.js';
import zh from '../lang/zh.js';
import ja from '../lang/ja.js';

export const LANGS = [
	['ru', 'Русский'], ['en', 'English'], ['uk', 'Українська'], ['es', 'Español'], ['it', 'Italiano'], ['de', 'Deutsch'],
	['fr', 'Français'], ['pl', 'Polski'], ['zh', '中文'], ['ja', '日本語'],
];
const DICTS = { en, uk, es, it, de, fr, pl, zh, ja };
const LOCALES = { ru: 'ru-RU', en: 'en-US', uk: 'uk-UA', es: 'es-ES', it: 'it-IT', de: 'de-DE', fr: 'fr-FR', pl: 'pl-PL', zh: 'zh-CN', ja: 'ja-JP' };

function detect() {
	try { const saved = JSON.parse(localStorage.getItem('asc.lang') ?? 'null'); if (saved && (saved === 'ru' || DICTS[saved])) return saved; } catch {}
	const nav = (navigator.languages?.[0] ?? navigator.language ?? 'en').slice(0, 2).toLowerCase();
	if (nav === 'ru' || DICTS[nav]) return nav;
	if (nav === 'be' || nav === 'kk') return 'ru';
	return 'en';
}
export let lang = detect();
export const locale = () => LOCALES[lang] ?? 'en-US';
export function setLang(code) { try { localStorage.setItem('asc.lang', JSON.stringify(code)); } catch {} }

/** Translate a Russian source string; {0}, {1}… are replaced by the arguments. */
export function t(s, ...args) {
	let r = s;
	if (lang !== 'ru') r = DICTS[lang]?.[s] ?? en[s] ?? s;
	return args.length ? r.replace(/\{(\d+)\}/g, (m, i) => (args[i] !== undefined ? args[i] : m)) : r;
}
/** Translate only if the whole string is a known key (used for messages coming from the native side). */
export const tMaybe = (s) => (typeof s === 'string' && lang !== 'ru' && (DICTS[lang]?.[s] ?? en[s])) || s;

/** Translate static text and title/placeholder attributes inside a DOM subtree. */
export function translateDom(root = document.body) {
	if (lang === 'ru') return;
	const CYR = /[А-Яа-яЁё]/;
	const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	for (let n = w.nextNode(); n; n = w.nextNode()) {
		const v = n.nodeValue; if (!CYR.test(v)) continue;
		const k = v.trim(); n.nodeValue = v.replace(k, t(k));
	}
	root.querySelectorAll('[title],[placeholder]').forEach((el) => {
		for (const a of ['title', 'placeholder']) { const v = el.getAttribute(a); if (v && CYR.test(v)) el.setAttribute(a, t(v)); }
	});
	document.documentElement.lang = lang;
}
