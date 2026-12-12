# Manager (Tauri 2 + React + TS)

Desktop manager for installing/updating the Munchkin Multilang runtime and language data.

## Scripts

```bash
npm run dev          # Vite dev server (browser preview)
npm run build        # tsc + Vite production build
npm run tauri dev    # Tauri dev window
npm run tauri build  # Tauri bundle (Windows)
```

## Current state

The UI is wired to three Tauri commands:

- `detect_game` — checks `MUNCHKIN_DIR` and the default Steam paths;
- `get_status` — checks whether our plugin folder exists;
- `install_mod` — a stub that returns a message.

The real installer/updater is implemented after the SA/prototype phase. It must not modify game
files; it only adds BepInEx, our plugin and `languages/*.txt`.

## Requirements

- Node.js 24+
- Rust stable
- WebView2 (Windows 10/11)
- Tauri CLI (installed as a dev dependency)
