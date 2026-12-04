// KeyboardEvent.code → HID Keyboard/Keypad usage (page 0x07) and Russian-friendly labels.

const map = {};
const label = {};
const add = (code, usage, name) => { map[code] = usage; label[usage] = name; };

'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach((c, i) => add('Key' + c, 0x04 + i, c));
'1234567890'.split('').forEach((c, i) => add('Digit' + c, 0x1e + i, c));
add('Enter', 0x28, 'Enter'); add('Escape', 0x29, 'Esc'); add('Backspace', 0x2a, 'Backspace');
add('Tab', 0x2b, 'Tab'); add('Space', 0x2c, 'Пробел'); add('Minus', 0x2d, '-'); add('Equal', 0x2e, '=');
add('BracketLeft', 0x2f, '['); add('BracketRight', 0x30, ']'); add('Backslash', 0x31, '\\');
add('Semicolon', 0x33, ';'); add('Quote', 0x34, "'"); add('Backquote', 0x35, '`'); add('Comma', 0x36, ',');
add('Period', 0x37, '.'); add('Slash', 0x38, '/'); add('CapsLock', 0x39, 'Caps Lock');
for (let i = 1; i <= 12; i++) add('F' + i, 0x39 + i, 'F' + i);
add('PrintScreen', 0x46, 'Print Screen'); add('ScrollLock', 0x47, 'Scroll Lock'); add('Pause', 0x48, 'Pause');
add('Insert', 0x49, 'Insert'); add('Home', 0x4a, 'Home'); add('PageUp', 0x4b, 'Page Up'); add('Delete', 0x4c, 'Delete');
add('End', 0x4d, 'End'); add('PageDown', 0x4e, 'Page Down'); add('ArrowRight', 0x4f, '→'); add('ArrowLeft', 0x50, '←');
add('ArrowDown', 0x51, '↓'); add('ArrowUp', 0x52, '↑'); add('NumLock', 0x53, 'Num Lock');
add('NumpadDivide', 0x54, 'Num /'); add('NumpadMultiply', 0x55, 'Num *'); add('NumpadSubtract', 0x56, 'Num -');
add('NumpadAdd', 0x57, 'Num +'); add('NumpadEnter', 0x58, 'Num Enter');
'1234567890'.split('').forEach((c, i) => add('Numpad' + c, 0x59 + i, 'Num ' + c));
add('NumpadDecimal', 0x63, 'Num .'); add('ContextMenu', 0x65, 'Меню');
for (let i = 13; i <= 24; i++) add('F' + i, 0x68 + (i - 13), 'F' + i);
// modifiers as standalone keys (used in macros)
add('ControlLeft', 0xe0, 'Ctrl'); add('ShiftLeft', 0xe1, 'Shift'); add('AltLeft', 0xe2, 'Alt'); add('MetaLeft', 0xe3, 'Win');
add('ControlRight', 0xe4, 'Ctrl (пр.)'); add('ShiftRight', 0xe5, 'Shift (пр.)'); add('AltRight', 0xe6, 'Alt (пр.)'); add('MetaRight', 0xe7, 'Win (пр.)');

export const codeToUsage = (code) => map[code];
export const usageLabel = (u) => label[u] ?? `0x${u.toString(16).padStart(2, '0')}`;
export const isModifierCode = (code) => /^(Control|Shift|Alt|Meta)(Left|Right)$/.test(code);

export const MOD = { CTRL: 1, SHIFT: 2, ALT: 4, WIN: 8 };
export function modsFromEvent(e) {
	return (e.ctrlKey ? MOD.CTRL : 0) | (e.shiftKey ? MOD.SHIFT : 0) | (e.altKey ? MOD.ALT : 0) | (e.metaKey ? MOD.WIN : 0);
}
export function comboLabel(mods, usage) {
	const parts = [];
	if (mods & MOD.CTRL) parts.push('Ctrl');
	if (mods & MOD.SHIFT) parts.push('Shift');
	if (mods & MOD.ALT) parts.push('Alt');
	if (mods & MOD.WIN) parts.push('Win');
	if (usage) parts.push(usageLabel(usage));
	return parts.join(' + ') || '—';
}
