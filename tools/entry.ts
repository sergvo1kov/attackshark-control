import { Buffer as _Buffer } from 'node:buffer';
if (!(globalThis as any).Buffer) (globalThis as any).Buffer = _Buffer;
if (!(Uint8Array.prototype as any).toHex) {
  (Uint8Array.prototype as any).toHex = function () { return Array.from(this as Uint8Array, (b) => b.toString(16).padStart(2, '0')).join(''); };
}
// Requires: git clone https://github.com/HarukaYamamoto0/attack-shark-x11-driver vendor/attack-shark-x11-driver
// Run: bun tools/build.ts  (writes src/lib/shark-protocol.js)
export * from '../vendor/attack-shark-x11-driver/src/index';
