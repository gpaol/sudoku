<div align="center">

# Sudoku

**A modern, accessible and multilingual Sudoku game built with plain HTML, CSS and JavaScript.**

[![Live demo](https://img.shields.io/badge/demo-play%20now-4f46e5?style=flat-square)](https://gpaol.github.io/sudoku/)
[![License: MIT](https://img.shields.io/badge/license-MIT-22c55e?style=flat-square)](LICENSE)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Dependencies](https://img.shields.io/badge/dependencies-none-0ea5e9?style=flat-square)
![PWA](https://img.shields.io/badge/PWA-installable%20%26%20offline-5a0fc8?style=flat-square&logo=pwa&logoColor=white)

[**Play now »**](https://gpaol.github.io/sudoku/)

<br>

<img src="docs/screenshots/desktop-light.png" alt="Sudoku game on desktop, light theme, with notes and the number 5 highlighted" width="900">

</div>

---

## Table of contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Getting started](#getting-started)
- [How to play](#how-to-play)
- [Controls](#controls)
- [Difficulty levels](#difficulty-levels)
- [Languages](#languages)
- [Accessibility](#accessibility)
- [Project structure](#project-structure)
- [Architecture](#architecture)
- [Changelog](#changelog)
- [Deploying to GitHub Pages](#deploying-to-github-pages)
- [Installing the app](#installing-the-app)
- [Browser support](#browser-support)
- [Contributing](#contributing)
- [License](#license)

## Features

**Gameplay**

- Four difficulty levels: Easy, Medium, Hard and Expert.
- Every generated puzzle has **exactly one solution**.
- Pencil-mark **notes**, **undo**, **hints** and **erase**.
- Optional **mistake checking** with a 3-mistake limit, or a classic mode that never reveals errors.
- Prevents placing a number that already appears in the same row, column or 3×3 box, and highlights the cell that blocks the move.
- Timer with pause (the board is hidden while paused).
- Highlighting of the selected row, column, box and of every cell with the same number.
- Remaining count for each number on the number pad.
- Automatic save: the game, settings, language and theme are restored after a reload.
- **Print to play on paper**: the Print button (or <kbd>Ctrl</kbd> + <kbd>P</kbd>) prints a clean, black-and-white sheet with only the initial numbers of the current puzzle, whatever the theme.

**Fast input**

- **Sticky number**: pick a number once (from the pad, the keyboard or by clicking a cell that contains it), then click empty cells to fill them.
- **Custom cursor**: over the board the mouse pointer shows the selected number, or an eraser.
- **Mouse wheel**: scroll over the board to cycle through the numbers and the eraser.
- Clicking a cell that holds the selected number clears it.

**Design**

- Clean, responsive layout from 320 px phones to large desktop screens.
- Light and dark themes (follows the system preference by default).
- Smooth, subtle animations that respect *reduced motion* settings.

**Progressive Web App**

- **Installable** on desktop and mobile (Install button in the header, or the browser menu).
- **Works offline**: after the first visit the whole game is cached by a service worker.
- **Update notification**: when a new version is published, the player is offered a one-click update.

## Screenshots

<table>
  <tr>
    <th>Dark theme</th>
    <th>Mobile (light)</th>
    <th>Mobile (dark)</th>
  </tr>
  <tr>
    <td><img src="docs/screenshots/desktop-dark.png" alt="Desktop, dark theme" width="420"></td>
    <td><img src="docs/screenshots/mobile-light.png" alt="Mobile, light theme" width="200"></td>
    <td><img src="docs/screenshots/mobile-dark.png" alt="Mobile, dark theme" width="200"></td>
  </tr>
</table>

## Getting started

The game is a static website with no build step and no dependencies.

```bash
git clone https://github.com/gpaol/sudoku.git
cd sudoku
```

Then either open `index.html` directly in a browser, or serve the folder locally:

```bash
# Python 3
python -m http.server 8080

# or Node.js
npx serve .
```

and visit <http://localhost:8080>.

> Opening `index.html` from disk is fine for playing, but the PWA features (offline mode, installation) require the page to be served over `http://localhost` or HTTPS.

## How to play

Fill the 9×9 grid so that every **row**, every **column** and every **3×3 box** contains the numbers 1 to 9 exactly once.

1. Choose a number on the number pad (or scroll the mouse wheel over the board).
2. Click the empty cells where that number belongs.
3. Use **Notes** to write candidate numbers in a cell.
4. Use **Hint** when you are stuck, and **Undo** to take back a move.

When *Show mistakes* is enabled, wrong numbers are highlighted in red and the game ends after three mistakes.
Clicking a wrong number clears it.

## Controls

### Mouse and touch

| Action | Result |
| --- | --- |
| Click a number on the pad | Selects that number (click it again to deselect) |
| Click a cell with a number | Selects that number |
| Click an empty cell | Places the selected number |
| Click a cell with the selected number | Clears the cell |
| Scroll the wheel over the board | Cycles through numbers 1–9 and the eraser |
| Click a cell with the eraser selected | Clears the cell |

### Keyboard

| Key | Action |
| --- | --- |
| <kbd>←</kbd> <kbd>↑</kbd> <kbd>→</kbd> <kbd>↓</kbd> | Move between cells |
| <kbd>Home</kbd> / <kbd>End</kbd> | First / last cell of the row (with <kbd>Ctrl</kbd>: of the board) |
| <kbd>1</kbd>–<kbd>9</kbd> | Enter a number and select it |
| <kbd>Enter</kbd> / <kbd>Space</kbd> | Place the selected number in the focused cell |
| <kbd>Delete</kbd> / <kbd>Backspace</kbd> / <kbd>0</kbd> | Erase the cell |
| <kbd>Esc</kbd> | Clear the selected number |
| <kbd>N</kbd> | Toggle notes mode |
| <kbd>H</kbd> | Reveal a hint |
| <kbd>P</kbd> | Pause or resume |
| <kbd>Ctrl</kbd> + <kbd>Z</kbd> | Undo the last move |
| <kbd>Ctrl</kbd> + <kbd>P</kbd> | Print the puzzle (initial numbers only) |

## Difficulty levels

Difficulty is controlled by the number of given clues; uniqueness of the solution is always verified.

| Level | Given clues (target) |
| --- | --- |
| Easy | 40 – 45 |
| Medium | 32 – 36 |
| Hard | 27 – 31 |
| Expert | 22 – 26 |

## Languages

The interface is available in **English, Italiano, Español, Français, Deutsch and Português**.
The language is detected from the browser culture (`navigator.languages`), falls back to English, and can be changed at any time from the flag menu in the header.

### Adding a language

1. Add a new dictionary to `translations` in [`js/i18n.js`](js/i18n.js), copying every key of the `en` block.
2. Add its native name to `languageNames` in the same file.
3. Add a flag image as `images/flags/<code>.svg` (60×40 viewBox).

## Accessibility

- Fully playable with the keyboard; visible focus indicator on every control.
- The board uses the ARIA `grid` pattern; every cell has a descriptive label (row, column, value, notes, state).
- Game events (placed numbers, mistakes, hints, blocked moves) are announced through a polite live region.
- The language menu follows the WAI-ARIA *listbox* pattern.
- Touch targets of at least 44×44 px.
- Supports `prefers-color-scheme`, `prefers-reduced-motion` and Windows High Contrast (`forced-colors`).
- The page language (`lang`) is updated when the language changes.

## Project structure

```text
sudoku/
├── index.html              # Page markup, dialogs and ARIA structure (loads the .min assets)
├── index.min.html          # Minified copy of index.html (cached for offline use)
├── manifest.webmanifest    # PWA manifest (name, icons, colors, screenshots)
├── sw.js                   # Service worker: offline cache and updates
├── sw.min.js               # Minified service worker (the one registered by the app)
├── web.config              # IIS configuration (MIME types, caching)
├── css/
│   ├── styles.css          # Design tokens, themes, layout and components
│   └── styles.min.css      # Minified stylesheet loaded by the page
├── js/
│   ├── sudoku-engine.js    # Puzzle generation, solving and validation (no DOM)
│   ├── i18n.js             # Translations and language detection
│   ├── app.js              # Game state, rendering, input and persistence
│   ├── pwa.js              # Service worker registration, install and update UI
│   └── *.min.js            # Minified builds of the four scripts above, loaded by the page
├── icons/                  # App icons (SVG sources and PNG sizes)
├── images/
│   └── flags/              # SVG flags for the language menu
├── docs/
│   └── screenshots/        # Images used in this README and in the manifest
├── .editorconfig           # Editor settings (indentation, line endings)
├── .gitattributes          # Git line-ending rules
├── .gitignore              # Files excluded from version control
├── .nojekyll               # Tells GitHub Pages to serve files as they are
├── CHANGELOG.md            # Release notes for every version
├── LICENSE                 # MIT license
└── README.md
```

The non-minified files are the readable sources. Whenever you change one of them, regenerate its `.min` counterpart: the page and the service worker load and cache the minified versions.

## Architecture

The code is split into three independent modules, loaded as plain scripts:

| Module | Responsibility |
| --- | --- |
| `SudokuEngine` | Pure logic with no DOM access. Generates a full solution with randomized backtracking, then removes clues (in symmetric pairs, then one by one) while a solver confirms the puzzle still has a single solution. The solver uses bitmasks and the *minimum remaining values* heuristic, so generation takes only milliseconds. |
| `I18n` | Holds the dictionaries, resolves the language (saved choice → browser cultures → English), translates `data-i18n` attributes and notifies listeners on change. |
| `app.js` | Owns the game state, renders the board, handles mouse, wheel and keyboard input, the timer, undo history, dialogs and `localStorage` persistence. |
| `pwa.js` + `sw.js` | Register the service worker, cache the app shell for offline use, show the Install button and the update notification. |

Data saved in `localStorage`:

| Key | Content |
| --- | --- |
| `sudoku.game` | Current game (puzzle, solution, values, notes, timer, history, selected number) |
| `sudoku.settings` | User preferences (e.g. show mistakes) |
| `sudoku.language` | Chosen language |
| `sudoku.theme` | Chosen theme (`light` / `dark`) |

## Changelog

All notable changes are listed in [CHANGELOG.md](CHANGELOG.md). The current version is **1.0.1**.

## Deploying to GitHub Pages

1. Push the repository to GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and the `/ (root)` folder, then save.
4. After a minute the game is available at <https://gpaol.github.io/sudoku/>.

The `.nojekyll` file tells GitHub Pages to serve the files as they are.

### Deploying to IIS

Copy the repository content to the site folder. The included [`web.config`](web.config):

- registers the `.webmanifest` MIME type (`application/manifest+json`): **IIS returns 404 for it by default**, which prevents installation and offline mode;
- disables client caching for `sw.min.js`, `index.html` and the manifest so new releases are detected immediately.

The site must be served over **HTTPS** with a valid certificate.

### Releasing a new version

The service worker serves the game from a versioned cache. When you publish changes:

1. Increase `CACHE_VERSION` in [`sw.js`](sw.js) and keep the corresponding version in `sw.min.js` in sync (for example `v1.0.0` → `v1.1.0`).
2. If you add a new file needed offline, also add it to the `APP_SHELL` list in both service-worker files.
3. Add a section for the new version to [CHANGELOG.md](CHANGELOG.md).
4. Push to `main` and tag the release (for example `git tag v1.0.1 && git push origin v1.0.1`). Returning players see a *"A new version is available"* banner and get the update with one click; their saved game is kept.

## Installing the app

| Platform | How to install |
| --- | --- |
| Chrome / Edge (desktop) | Click the **Install** button in the header, or the install icon in the address bar |
| Chrome (Android) | **Install** button, or menu **⋮ → Install app** |
| Safari (iOS / iPadOS) | **Share → Add to Home Screen** |
| Safari (macOS) | **File → Add to Dock** |

> The in-page **Install** button relies on the `beforeinstallprompt` event, available only in Chromium-based browsers (Chrome, Edge, Opera, Samsung Internet). Firefox desktop does not support installing web apps; on Firefox for Android use the menu **⋮ → Install**.

## Browser support

Recent versions of **Chrome, Edge, Firefox and Safari** (desktop and mobile).
The app relies on modern web platform features such as the `<dialog>` element, CSS `:has()`, `color-mix()` and container query units.

## Contributing

Contributions are welcome:

1. Fork the repository and create a branch: `git checkout -b feature/my-feature`.
2. Keep the existing style: English identifiers and comments, 2-space indentation (see `.editorconfig`).
3. Test in both themes, in at least two languages, with the keyboard only and on a narrow screen.
4. Open a pull request describing the change.

Bug reports and ideas can be submitted through [GitHub Issues](https://github.com/gpaol/sudoku/issues).

## License

Released under the [MIT License](LICENSE). © 2026 Paolo Gaetano.
