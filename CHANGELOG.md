# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] - 2026-12-31

### Added

- Print button in the header (and <kbd>Ctrl</kbd> + <kbd>P</kbd>) that prints the current puzzle with only its initial numbers, so it can be solved on paper. The sheet shows the difficulty and date, is always black on white regardless of the theme, and is translated in all supported languages.

### Changed

- The page title (browser tab, bookmarks, installed app window) is now "Sudoku - Train your mind, one square at a time", translated in every supported language. The same slogan appears under the title on the printed sheet.
- A new game (and a restart) now selects the first cell, in reading order, that holds the lowest digit of the puzzle, instead of the first empty cell. That digit also becomes the selected number, so it is ready to be placed (cursor, number pad and highlights).

## [1.0.1] - 2026-12-31

### Fixed

- The minified page (`index.min.html`) did not display the game board: it was missing the board container and other elements required by `app.js`. It is now generated from `index.html` and contains the same elements.
- The IIS `web.config` disabled client caching for `sw.js` instead of `sw.min.js`, the service worker that is actually registered, so updates could be detected late.

### Changed

- Service worker cache renamed to `sudoku-v1.0.1`, so installed copies of the app download the fixed files and offer the update banner.
- Documented the release procedure for the minified service worker (`sw.min.js`) in the README.

## [1.0.0] - 2026-12-02

### Added

- Sudoku game with four difficulty levels (Easy, Medium, Hard, Expert) and puzzles with a unique solution.
- Notes (pencil marks), hints, undo, erase, pause, timer and automatic saving of the current game.
- Optional "Show mistakes" setting with a three-mistake limit.
- Sticky number selection, a mouse cursor that shows the selected number, and mouse wheel selection of numbers and the eraser.
- Prevention of duplicate digits in the same row, column or 3×3 box.
- Keyboard support, ARIA grid pattern and screen reader announcements.
- Light and dark themes.
- Six languages (English, Italian, Spanish, French, German, Portuguese) chosen from the browser culture, with an accessible language picker and SVG flags.
- Progressive Web App support: web app manifest, install button, offline mode and update notification.
- IIS configuration (`web.config`) with the `.webmanifest` MIME type.
- English documentation, screenshots and MIT license.

[1.1.0]: https://github.com/gpaol/sudoku/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/gpaol/sudoku/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/gpaol/sudoku/releases/tag/v1.0.0
