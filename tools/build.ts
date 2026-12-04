const r = await Bun.build({
  entrypoints: [new URL('./entry.ts', import.meta.url).pathname], target: 'browser', format: 'esm', minify: false, outdir: new URL('./out', import.meta.url).pathname, banner: '// Attack Shark X11 protocol: bundled from github.com/HarukaYamamoto0/attack-shark-x11-driver (MIT, (c) 2026 HarukaYamamoto0)',
  plugins: [{ name: 'stubs', setup(b) {
    b.onResolve({ filter: /^node-hid$/ }, () => ({ path: new URL('./stub-nodehid.ts', import.meta.url).pathname }));
    b.onResolve({ filter: /^node:events$/ }, () => ({ path: new URL('./stub-events.ts', import.meta.url).pathname }));
  }}],
});
console.log(r.success, r.logs.map(String).join('\n'));
// Drop a leftover debug log from the upstream driver and install the bundle.
if (r.success) {
  const out = new URL('./out/entry.js', import.meta.url).pathname;
  const code = (await Bun.file(out).text()).replace(/^\s*console\.log\(builder\.build\(this\.connectionMode\)\.toHex\(\)\);\n/m, '');
  await Bun.write(new URL('../src/lib/shark-protocol.js', import.meta.url).pathname, code);
}
