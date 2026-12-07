<p align="center"><img src="src/assets/logo.png" width="96" alt="AttackShark Control Center"></p>

<h1 align="center">AttackShark Control Center</h1>

<p align="center"><b>English</b> · <a href="README.ru.md">Русский</a></p>

<p align="center">A modern configurator for Attack Shark gear: the <b>X11</b> mouse and the <b>X68HE</b> magnetic keyboard.<br>
One app instead of two official ones: Liquid Glass UI, smooth animations, tray and autostart.</p>

---

<p align="center"><img src="docs/screenshots/en/mouse-overview.webp" width="820" alt="Mouse overview"></p>

<table>
<tr>
<td width="50%"><img src="docs/screenshots/en/keyboard-overview.webp" alt="Keyboard with live key depth"><p align="center"><sub>Keyboard with live key depth</sub></p></td>
<td width="50%"><img src="docs/screenshots/en/keyboard-lighting.webp" alt="Keyboard lighting effects"><p align="center"><sub>Keyboard lighting effects</sub></p></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/en/appearance.webp" alt="Appearance settings"><p align="center"><sub>Appearance settings</sub></p></td>
<td width="50%"><img src="docs/screenshots/en/light-theme.webp" alt="Light theme"><p align="center"><sub>Light theme</sub></p></td>
</tr>
</table>

## Why

The official Attack Shark software looks dated, the mouse and the keyboard need two separate programs, and neither is pleasant to use. This app puts everything in one window.

It is built for specific devices:

| Device | Status |
|---|---|
| Attack Shark X11 mouse (USB cable and 2.4 GHz receiver) | ✅ supported |
| Attack Shark X68HE keyboard (USB cable) | ✅ supported |

Support for other Attack Shark mice and keyboards may come later, but there are no promises.

> The interface is available in 10 languages: English, Russian, Ukrainian, Spanish, Italian, German, French, Polish, Chinese and Japanese. By default it follows your Windows language and can be changed in Settings.

## X11 mouse

- **DPI**: up to 6 stages from 50 to 22,000, a colour per stage, DPI change indication
- **On-screen display**: a glass pop-up with the current DPI or profile over your game when you press the mouse button
- **Sensor**: polling rate 125–1000 Hz, angle snapping, ripple control, button debounce 4–50 ms; experimental Motion Sync and LOD
- **Buttons**: mouse, DPI, media, system actions, quick shortcuts (lock PC, screenshot, show desktop, clipboard…), custom key combos, profiles, lighting
- **Launch programs** from a mouse button: any .exe, shortcut or website
- **Macros**: record keys and mouse buttons with delays, repeat modes; stored in the mouse
- **Lighting**: 7 modes, colour, brightness, speed
- **Power**: battery level in the window and the tray, low-battery notifications, 48-hour chart and runtime estimate, sleep timers
- **Profiles**: 5 onboard profiles, export / import to a file, factory reset
- **Lab**: real polling rate meter, DPI accuracy check, button chatter test, CPS test

## X68HE keyboard

- **Live view**: see how deep every key is pressed, straight from the Hall-effect sensors
- **Actuation**: per-key actuation and release points, Rapid Trigger with separate press / release sensitivity, top and bottom dead zones, presets
- **Snap Tap**: key pairs where the last press wins (A ⇄ D, W ⇄ S or your own)
- **Remapping**: any key, key combo, media function, or disable a key
- **Lighting**: 21 effects with live previews, custom colour or rainbow, brightness, speed; can follow the mouse's DPI colour
- **Settings**: polling rate up to 8 kHz, anti-mistouch, RT stabilisation, WASD ⇄ arrows, 4 profiles
- **Service**: firmware updates from the official update server or a file, recovery from bootloader mode, sensor calibration with a live key map, factory reset

## For both devices

- **Per-game profiles**: open a game and the mouse and keyboard switch to their profiles automatically
- **10 languages**: English, Русский, Українська, Español, Italiano, Deutsch, Français, Polski, 中文, 日本語
- **Appearance**: Liquid Glass or AttackShark Studio style, accent color, dark, light or system theme, Acrylic / Mica / Blur window backdrop with adjustable dimming, glass blur and density, several animated backgrounds
- Runs in the tray, starts with Windows
- **In-app updates**: new versions from GitHub install over the current one in a click, settings are kept

All settings are written to the devices' own memory, so they work on any computer without the app. The exceptions are launching programs from a button, the DPI pop-up, notifications and per-game profiles: these need the app running (it can sit in the tray).

## Safety

The native layer only lets known commands through to the devices. Dangerous operations (erasing memory, changing the model ID, putting the mouse into its bootloader) are blocked entirely. Keyboard firmware, calibration and factory reset are only available from dedicated dialogs with confirmation; flashing follows the official driver's procedure and, if anything goes wrong, the keyboard can be recovered by flashing again from the same app. Attack Shark does not publish mouse firmware, so there is no mouse firmware update.

## Installation

1. Open [Releases](../../releases/latest).
2. Download `AttackShark.Control_x.y.z_x64-setup.exe` and run it.
3. Plug in your devices.

Requires Windows 10/11 with WebView2 (already included in Windows 11).

## Building from source

```bash
npm install
npx tauri build
```

You need [Rust](https://rustup.rs) and Node.js 20+. The installer ends up in `src-tauri/target/release/bundle/nsis/`.

You can preview the UI without any devices: serve the `src` folder with any static server and open `index.html?demo`.

Releases are built automatically: bump the version in `src-tauri/tauri.conf.json` and push to `main`.

## Project layout

- `src/` — UI (plain HTML/CSS/JS, no bundler)
- `src/lib/shark-protocol.js` — mouse protocol, bundled from [attack-shark-x11-driver](https://github.com/HarukaYamamoto0/attack-shark-x11-driver) (`tools/build.ts`)
- `src/lib/device.js` — mouse: command queue, profiles, X11 button layout, events, demo mode
- `src/lib/keyboard.js` — keyboard: RY5088 protocol, magnetic switches, layout, live travel, service functions, demo mode
- `src-tauri/` — native Rust side: HID for both devices, firmware flasher, tray, autostart, on-screen display, foreground app watcher

## Credits and licences

- X11 protocol: [HarukaYamamoto0/attack-shark-x11-driver](https://github.com/HarukaYamamoto0/attack-shark-x11-driver) (MIT)
- RY5088 protocol decoded from the official driver; the live travel format was cross-checked with notes from [peko/Magnetic_MIDI](https://github.com/peko/Magnetic_MIDI) and [dniminenn/sharkfin](https://github.com/dniminenn/sharkfin)
- [Inter](https://rsms.me/inter/) typeface (SIL Open Font License 1.1)

The project is MIT licensed, see [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

This project is not affiliated with or endorsed by Attack Shark or Rongyuan. All trademarks belong to their owners.
