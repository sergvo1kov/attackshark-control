// Minimal browser EventEmitter used instead of node:events
export class EventEmitter {
  private _l = new Map<string, Function[]>();
  on(e: string, f: Function) { (this._l.get(e) ?? this._l.set(e, []).get(e)!).push(f); return this; }
  off(e: string, f: Function) { const a = this._l.get(e); if (a) this._l.set(e, a.filter((x) => x !== f)); return this; }
  once(e: string, f: Function) { const w = (...a: unknown[]) => { this.off(e, w); f(...a); }; return this.on(e, w); }
  emit(e: string, ...a: unknown[]) { const l = this._l.get(e); if (!l || !l.length) return false; for (const f of [...l]) f(...a); return true; }
  removeAllListeners(e?: string) { e ? this._l.delete(e) : this._l.clear(); return this; }
  listenerCount(e: string) { return this._l.get(e)?.length ?? 0; }
}
export default EventEmitter;
