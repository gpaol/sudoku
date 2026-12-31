/**
 * Sudoku application controller.
 * Handles game state, rendering, user input, persistence and accessibility.
 */
(() => {
  'use strict';

  const { CELL_COUNT, SIZE, PEERS, UNITS, getRow, getColumn, getBox } = SudokuEngine;

  const MAX_MISTAKES = 3;
  const MAX_HISTORY = 300;
  // Special value of `game.activeDigit`: every click on the board erases the clicked cell.
  const ERASE_TOOL = 'erase';
  const DEFAULT_DIFFICULTY = 'medium';
  const STORAGE_KEYS = Object.freeze({ game: 'sudoku.game', theme: 'sudoku.theme', settings: 'sudoku.settings' });
  const GameStatus = Object.freeze({ playing: 'playing', paused: 'paused', won: 'won', lost: 'lost' });

  const elements = {
    board: document.getElementById('board'),
    difficultyValue: document.getElementById('difficulty-value'),
    mistakesValue: document.getElementById('mistakes-value'),
    showMistakesToggle: document.getElementById('show-mistakes-toggle'),
    hintsValue: document.getElementById('hints-value'),
    timerValue: document.getElementById('timer-value'),
    pauseButton: document.getElementById('pause-button'),
    pauseOverlay: document.getElementById('pause-overlay'),
    resumeButton: document.getElementById('resume-button'),
    loadingOverlay: document.getElementById('loading-overlay'),
    undoButton: document.getElementById('undo-button'),
    eraseButton: document.getElementById('erase-button'),
    notesButton: document.getElementById('notes-button'),
    hintButton: document.getElementById('hint-button'),
    numberPad: document.getElementById('number-pad'),
    newGameButton: document.getElementById('new-game-button'),
    newGameDialog: document.getElementById('new-game-dialog'),
    resultDialog: document.getElementById('result-dialog'),
    resultIcon: document.getElementById('result-icon'),
    resultTitle: document.getElementById('result-title'),
    resultMessage: document.getElementById('result-message'),
    languagePicker: document.getElementById('language-picker'),
    languageButton: document.getElementById('language-button'),
    languageList: document.getElementById('language-list'),
    languageFlag: document.getElementById('language-flag'),
    languageName: document.getElementById('language-name'),
    themeToggle: document.getElementById('theme-toggle'),
    printButton: document.getElementById('print-button'),
    printGrid: document.getElementById('print-grid'),
    printMeta: document.getElementById('print-meta'),
    liveRegion: document.getElementById('live-region')
  };

  /** @type {HTMLElement[]} */
  const cellElements = [];
  /** @type {HTMLButtonElement[]} */
  const numberButtons = [];

  let game = null;
  let settings = loadSettings();
  let timerId = null;
  let announceTimeoutId = null;
  // True when the player explicitly selected an editable cell and has not filled it yet:
  // the next number pad click then fills that cell (cell-first input).
  let awaitingDigit = false;

  /* ---------------------------------------------------------------------- */
  /* Game state                                                             */
  /* ---------------------------------------------------------------------- */

  /** Returns the first cell (reading order) holding the lowest digit of the puzzle. */
  function findInitialSelection(puzzle) {
    for (let digit = 1; digit <= SIZE; digit++) {
      const index = puzzle.indexOf(digit);
      if (index !== -1) return index;
    }
    return 0;
  }

  function createGame(difficulty) {
    const { puzzle, solution } = SudokuEngine.generatePuzzle(difficulty);
    const selected = findInitialSelection(puzzle);
    return {
      difficulty,
      puzzle,
      solution,
      values: puzzle.slice(),
      notes: new Array(CELL_COUNT).fill(0), // Bitmask of pencil marks per cell
      selected,
      notesMode: false,
      mistakes: 0,
      hintsUsed: 0,
      elapsedSeconds: 0,
      status: GameStatus.playing,
      activeDigit: puzzle[selected], // Sticky digit placed on every click of an editable cell (0 = none)
      history: []
    };
  }

  const isGiven = (index) => game.puzzle[index] !== 0;
  const isCorrect = (index) => game.values[index] !== 0 && game.values[index] === game.solution[index];
  const isWrong = (index) => game.values[index] !== 0 && game.values[index] !== game.solution[index];
  const isActive = () => game && game.status === GameStatus.playing;
  const hasNote = (index, digit) => (game.notes[index] & (1 << (digit - 1))) !== 0;
  // When mistakes are hidden, the player's numbers stay editable and correctness is never revealed.
  const isLocked = (index) => isGiven(index) || (settings.showMistakes && isCorrect(index));
  const isMarkedWrong = (index) => settings.showMistakes && isWrong(index);
  const isEditable = (index) => !isLocked(index);

  function snapshotCell(index) {
    return { index, value: game.values[index], notes: game.notes[index] };
  }

  function pushHistory(changes) {
    game.history.push(changes);
    if (game.history.length > MAX_HISTORY) game.history.shift();
  }

  /** Removes a placed digit from the notes of every peer; returns the snapshots of changed cells. */
  function clearPeerNotes(index, digit) {
    const bit = 1 << (digit - 1);
    const changes = [];
    for (const peer of PEERS[index]) {
      if (game.notes[peer] & bit) {
        changes.push(snapshotCell(peer));
        game.notes[peer] &= ~bit;
      }
    }
    return changes;
  }

  /** Counts how many cells show `digit`; with visible mistakes only correct entries count. */
  function countPlaced(digit) {
    let count = 0;
    for (let index = 0; index < CELL_COUNT; index++) {
      if (game.values[index] === digit && (!settings.showMistakes || isCorrect(index))) count++;
    }
    return count;
  }

  /** Returns the cells of every row/column/box containing `index` that are now fully correct. */
  function getCompletedUnitCells(index) {
    const units = [UNITS.rows[getRow(index)], UNITS.columns[getColumn(index)], UNITS.boxes[getBox(index)]];
    const cells = new Set();
    units.forEach((unit) => {
      if (unit.every(isCorrect)) unit.forEach((cell) => cells.add(cell));
    });
    return [...cells];
  }

  /* ---------------------------------------------------------------------- */
  /* Player actions                                                          */
  /* ---------------------------------------------------------------------- */

  function selectCell(index, moveFocus = true) {
    if (!game || index < 0 || index >= CELL_COUNT) return;
    const previous = game.selected;
    game.selected = index;

    cellElements[previous].tabIndex = -1;
    cellElements[previous].setAttribute('aria-selected', 'false');
    cellElements[index].tabIndex = 0;
    cellElements[index].setAttribute('aria-selected', 'true');
    if (moveFocus) cellElements[index].focus();

    renderHighlights();
  }

  function moveSelection(rowDelta, columnDelta) {
    const row = Math.min(SIZE - 1, Math.max(0, getRow(game.selected) + rowDelta));
    const column = Math.min(SIZE - 1, Math.max(0, getColumn(game.selected) + columnDelta));
    selectCell(row * SIZE + column);
    awaitingDigit = isEditable(game.selected);
  }

  /** Sets (or clears with 0) the sticky digit used by subsequent cell clicks. */
  function setActiveDigit(digit, shouldAnnounce = true) {
    if (!game || game.activeDigit === digit) return;
    game.activeDigit = digit;
    renderHighlights();
    renderControls();
    if (shouldAnnounce) announce(I18n.t(digit ? 'digitSelected' : 'digitCleared', { digit }));
    saveGame();
  }

  /** Releases the sticky digit once all nine of its cells are correctly filled. */
  function releaseCompletedDigit() {
    if (game.activeDigit && countPlaced(game.activeDigit) === SIZE) game.activeDigit = 0;
  }

  /**
   * Cell click behavior:
   * - a cell marked as wrong is cleared;
   * - a locked cell (fixed or verified number) makes that number the active digit;
   * - with hidden mistakes, a player's number becomes the active digit, is replaced by a
   *   different active digit, or is cleared when clicked again with the same active digit;
   * - an empty cell receives the active digit, if any; otherwise it waits for a number.
   */
  function handleCellClick(index) {
    if (!isActive()) return;
    selectCell(index);
    const value = game.values[index];

    if (game.activeDigit === ERASE_TOOL) {
      eraseCell();
      return;
    }

    // Clicking a player's number with the same active digit clears it (correct numbers included).
    if (value && !isGiven(index) && !game.notesMode && game.activeDigit === value) {
      eraseCell();
      return;
    }

    if (isMarkedWrong(index)) {
      eraseCell();
      awaitingDigit = true;
      return;
    }

    if (isLocked(index)) {
      awaitingDigit = false;
      setActiveDigit(value);
      return;
    }

    if (value && !game.notesMode) {
      if (!game.activeDigit) {
        awaitingDigit = true;
        setActiveDigit(value);
        return;
      }
    }

    if (game.activeDigit) {
      inputDigit(game.activeDigit);
      // In notes mode the player may keep adding pencil marks to the same cell.
      awaitingDigit = game.notesMode;
    } else {
      awaitingDigit = true;
    }
  }

  /**
   * Number pad click behavior:
   * - always makes the clicked number the active digit (clicking it again clears it);
   * - if the player just selected an editable cell, the number is also placed there.
   */
  function handleNumberPadClick(digit) {
    if (!isActive()) return;
    const placeInSelectedCell = awaitingDigit && isEditable(game.selected);

    if (!placeInSelectedCell && game.activeDigit === digit) {
      setActiveDigit(0);
      return;
    }

    setActiveDigit(digit, !placeInSelectedCell);
    if (placeInSelectedCell) {
      inputDigit(digit);
      awaitingDigit = game.notesMode;
    }
  }

  function inputDigit(digit) {
    if (!isActive()) return;
    const index = game.selected;

    if (isLocked(index)) {
      announce(I18n.t('cellLocked'));
      return;
    }

    if (game.notesMode) {
      toggleNote(index, digit);
      return;
    }

    if (game.values[index] === digit) return;

    // Sudoku rule: a number may not repeat in the same row, column or box.
    const blockingIndex = findBlockingCell(index, digit);
    if (blockingIndex !== -1) {
      shakeCell(index);
      pulseBlockingCell(blockingIndex);
      announce(I18n.t(getSharedUnitKey(index, blockingIndex), { digit }));
      return;
    }

    const changes = [snapshotCell(index)];
    game.values[index] = digit;
    game.notes[index] = 0;

    if (!settings.showMistakes) {
      // Classic mode: accept the number without revealing whether it is correct.
      changes.push(...clearPeerNotes(index, digit));
      pushHistory(changes);
      releaseCompletedDigit();
      renderAfterChange(changes);
      announce(I18n.t('correctNumber', { digit }));
      checkForWin();
    } else if (digit === game.solution[index]) {
      changes.push(...clearPeerNotes(index, digit));
      pushHistory(changes);
      releaseCompletedDigit();
      renderAfterChange(changes);
      const completed = getCompletedUnitCells(index);
      if (completed.length) flashCells(completed);
      announce(I18n.t('correctNumber', { digit }) + (completed.length ? ' ' + I18n.t('unitCompleted') : ''));
      checkForWin();
    } else {
      game.mistakes++;
      pushHistory(changes);
      renderAfterChange(changes);
      shakeCell(index);
      announce(I18n.t('incorrectNumber', { digit, count: game.mistakes, max: MAX_MISTAKES }));
      if (game.mistakes >= MAX_MISTAKES) endGame(GameStatus.lost);
    }
    saveGame();
  }

  function toggleNote(index, digit) {
    if (game.values[index] !== 0) return;
    const changes = [snapshotCell(index)];
    game.notes[index] ^= 1 << (digit - 1);
    pushHistory(changes);
    renderAfterChange(changes);
    announce(I18n.t('noteToggled', {
      digit,
      state: I18n.t(hasNote(index, digit) ? 'noteAdded' : 'noteRemoved')
    }));
    saveGame();
  }

  /** Clears the selected cell. Any number entered by the player can be erased; only given numbers are protected. */
  function eraseCell() {
    if (!isActive()) return;
    const index = game.selected;
    if (isGiven(index)) {
      announce(I18n.t('cellLocked'));
      return;
    }
    if (game.values[index] === 0 && game.notes[index] === 0) return;

    const changes = [snapshotCell(index)];
    game.values[index] = 0;
    game.notes[index] = 0;
    pushHistory(changes);
    // The emptied cell receives the next number chosen on the pad.
    awaitingDigit = true;
    renderAfterChange(changes);
    announce(I18n.t('cellErased'));
    saveGame();
  }

  function undo() {
    if (!isActive()) return;
    const changes = game.history.pop();
    if (!changes) {
      announce(I18n.t('nothingToUndo'));
      return;
    }
    // Restore in reverse order so the oldest snapshot of a cell wins.
    for (let i = changes.length - 1; i >= 0; i--) {
      const { index, value, notes } = changes[i];
      game.values[index] = value;
      game.notes[index] = notes;
    }
    selectCell(changes[0].index, false);
    renderAfterChange(changes);
    announce(I18n.t('moveUndone'));
    saveGame();
  }

  function useHint() {
    if (!isActive()) return;
    let index = game.selected;

    if (isGiven(index) || isCorrect(index)) {
      const candidates = [];
      for (let i = 0; i < CELL_COUNT; i++) {
        if (!isCorrect(i)) candidates.push(i);
      }
      if (!candidates.length) return;
      index = candidates[Math.floor(Math.random() * candidates.length)];
    }

    const digit = game.solution[index];
    const changes = [snapshotCell(index)];
    game.values[index] = digit;
    game.notes[index] = 0;
    changes.push(...clearPeerNotes(index, digit));
    game.hintsUsed++;
    pushHistory(changes);
    releaseCompletedDigit();
    awaitingDigit = false;

    selectCell(index);
    renderAfterChange(changes);
    cellElements[index].classList.add('is-hinted');
    window.setTimeout(() => cellElements[index].classList.remove('is-hinted'), 900);

    const completed = getCompletedUnitCells(index);
    if (completed.length) flashCells(completed);
    announce(I18n.t('hintRevealed', { digit, row: getRow(index) + 1, column: getColumn(index) + 1 }));
    checkForWin();
    saveGame();
  }

  function toggleNotesMode() {
    if (!game) return;
    game.notesMode = !game.notesMode;
    renderControls();
    announce(I18n.t(game.notesMode ? 'notesOn' : 'notesOff'));
    saveGame();
  }

  function togglePause() {
    if (!game) return;
    if (game.status === GameStatus.playing) {
      game.status = GameStatus.paused;
      announce(I18n.t('paused'));
    } else if (game.status === GameStatus.paused) {
      game.status = GameStatus.playing;
      announce(I18n.t('resume'));
    } else {
      return;
    }
    renderStatus();
    saveGame();
    if (game.status === GameStatus.playing) cellElements[game.selected].focus();
    else elements.resumeButton.focus();
  }

  function checkForWin() {
    if (game.values.every((value, i) => value === game.solution[i])) {
      endGame(GameStatus.won);
    } else if (!settings.showMistakes && game.values.every((value) => value !== 0)) {
      announce(I18n.t('boardFullWithErrors'));
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Settings                                                               */
  /* ---------------------------------------------------------------------- */

  function loadSettings() {
    const defaults = { showMistakes: true };
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.settings));
      return stored && typeof stored.showMistakes === 'boolean' ? { ...defaults, ...stored } : defaults;
    } catch {
      return defaults;
    }
  }

  function setShowMistakes(enabled) {
    settings.showMistakes = enabled;
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // The preference simply won't persist without storage.
    }
    if (!game) return;
    if (game.activeDigit && countPlaced(game.activeDigit) === SIZE) game.activeDigit = 0;
    renderAll();
    announce(I18n.t(enabled ? 'mistakesShown' : 'mistakesHidden'));
    saveGame();
  }

  function endGame(status) {
    game.status = status;
    stopTimer();
    renderStatus();
    saveGame();

    const won = status === GameStatus.won;
    elements.resultDialog.classList.toggle('dialog--won', won);
    elements.resultDialog.classList.toggle('dialog--lost', !won);
    elements.resultIcon.textContent = won ? '🏆' : '✖';
    elements.resultTitle.textContent = I18n.t(won ? 'congratulations' : 'gameOver');
    elements.resultMessage.textContent = won
      ? I18n.t('solvedMessage', {
        difficulty: I18n.t(game.difficulty).toLowerCase(),
        time: formatTime(game.elapsedSeconds),
        mistakes: game.mistakes,
        hints: game.hintsUsed
      })
      : I18n.t('gameOverMessage', { max: MAX_MISTAKES });

    if (won) flashCells([...Array(CELL_COUNT).keys()]);
    window.setTimeout(() => openDialog(elements.resultDialog), won ? 700 : 300);
  }

  /** Restarts the current puzzle from its initial state. */
  function restartGame() {
    if (!game) return;
    const selected = findInitialSelection(game.puzzle);
    Object.assign(game, {
      values: game.puzzle.slice(),
      notes: new Array(CELL_COUNT).fill(0),
      selected,
      mistakes: 0,
      hintsUsed: 0,
      elapsedSeconds: 0,
      status: GameStatus.playing,
      activeDigit: game.puzzle[selected],
      history: []
    });
    awaitingDigit = false;
    renderAll();
    startTimer();
    saveGame();
    announce(I18n.t('gameRestarted'));
    cellElements[game.selected].focus();
  }

  function startNewGame(difficulty) {
    stopTimer();
    elements.loadingOverlay.hidden = false;
    elements.board.setAttribute('aria-busy', 'true');

    // Defer generation so the loading overlay can paint first.
    window.setTimeout(() => {
      game = createGame(difficulty);
      awaitingDigit = false;
      elements.loadingOverlay.hidden = true;
      elements.board.removeAttribute('aria-busy');
      renderAll();
      startTimer();
      saveGame();
      announce(I18n.t('gameStarted', { difficulty: I18n.t(difficulty).toLowerCase() }));
      cellElements[game.selected].focus();
    }, 30);
  }

  /* ---------------------------------------------------------------------- */
  /* Timer                                                                  */
  /* ---------------------------------------------------------------------- */

  function startTimer() {
    stopTimer();
    timerId = window.setInterval(() => {
      if (!isActive() || document.hidden) return;
      game.elapsedSeconds++;
      renderTimer();
      if (game.elapsedSeconds % 5 === 0) saveGame();
    }, 1000);
  }

  function stopTimer() {
    if (timerId !== null) window.clearInterval(timerId);
    timerId = null;
  }

  function formatTime(totalSeconds) {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const pad = (value) => String(value).padStart(2, '0');
    return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
  }

  /* ---------------------------------------------------------------------- */
  /* Persistence                                                            */
  /* ---------------------------------------------------------------------- */

  function saveGame() {
    if (!game) return;
    try {
      localStorage.setItem(STORAGE_KEYS.game, JSON.stringify(game));
    } catch {
      // Ignore quota or privacy-mode errors: the game simply won't be resumed.
    }
  }

  function loadGame() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEYS.game));
      const isValid = data
        && Array.isArray(data.puzzle) && data.puzzle.length === CELL_COUNT
        && Array.isArray(data.solution) && data.solution.length === CELL_COUNT
        && Array.isArray(data.values) && data.values.length === CELL_COUNT
        && Array.isArray(data.notes) && data.notes.length === CELL_COUNT
        && SudokuEngine.DIFFICULTIES.includes(data.difficulty)
        && (data.status === GameStatus.playing || data.status === GameStatus.paused);
      if (!isValid) return null;
      return {
        ...data,
        activeDigit: data.activeDigit === ERASE_TOOL
          || (Number.isInteger(data.activeDigit) && data.activeDigit >= 0 && data.activeDigit <= SIZE) ? data.activeDigit : 0,
        history: Array.isArray(data.history) ? data.history : []
      };
    } catch {
      return null;
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Rendering                                                              */
  /* ---------------------------------------------------------------------- */

  function buildBoard() {
    const fragment = document.createDocumentFragment();
    for (let row = 0; row < SIZE; row++) {
      const rowElement = document.createElement('div');
      rowElement.className = 'board__row';
      rowElement.setAttribute('role', 'row');
      if (row % 3 === 2 && row < SIZE - 1) rowElement.classList.add('board__row--box-end');

      for (let column = 0; column < SIZE; column++) {
        const index = row * SIZE + column;
        const cell = document.createElement('div');
        cell.className = 'cell';
        cell.setAttribute('role', 'gridcell');
        cell.setAttribute('aria-selected', 'false');
        cell.tabIndex = -1;
        cell.dataset.index = String(index);
        if (column % 3 === 2 && column < SIZE - 1) cell.classList.add('cell--box-end');

        const value = document.createElement('span');
        value.className = 'cell__value';
        value.setAttribute('aria-hidden', 'true');

        const notes = document.createElement('span');
        notes.className = 'cell__notes';
        notes.setAttribute('aria-hidden', 'true');
        for (let digit = 1; digit <= SIZE; digit++) {
          const note = document.createElement('span');
          note.className = 'cell__note';
          note.dataset.digit = String(digit);
          notes.appendChild(note);
        }

        cell.append(value, notes);
        rowElement.appendChild(cell);
        cellElements[index] = cell;
      }
      fragment.appendChild(rowElement);
    }
    elements.board.appendChild(fragment);
  }

  function buildNumberPad() {
    for (let digit = 1; digit <= SIZE; digit++) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'number-button';
      button.dataset.digit = String(digit);
      button.innerHTML = `<span class="number-button__digit" aria-hidden="true">${digit}</span><span class="number-button__count" aria-hidden="true"></span>`;
      elements.numberPad.appendChild(button);
      numberButtons.push(button);
    }
  }

  function describeCell(index) {
    const position = I18n.t('cellPosition', { row: getRow(index) + 1, column: getColumn(index) + 1 });
    const value = game.values[index];
    if (value) {
      if (isGiven(index)) return `${position}, ${value}, ${I18n.t('cellGiven')}`;
      return isMarkedWrong(index) ? `${position}, ${value}, ${I18n.t('cellIncorrect')}` : `${position}, ${value}`;
    }
    if (game.notes[index]) {
      const list = [];
      for (let digit = 1; digit <= SIZE; digit++) if (hasNote(index, digit)) list.push(digit);
      return `${position}, ${I18n.t('cellNotes', { list: list.join(' ') })}`;
    }
    return `${position}, ${I18n.t('cellEmpty')}`;
  }

  function renderCell(index) {
    const cell = cellElements[index];
    const value = game.values[index];
    cell.firstChild.textContent = value ? String(value) : '';
    cell.classList.toggle('cell--given', isGiven(index));
    cell.classList.toggle('cell--user', value !== 0 && !isGiven(index));
    cell.classList.toggle('cell--wrong', isMarkedWrong(index));
    cell.setAttribute('aria-readonly', String(isLocked(index)));
    cell.setAttribute('aria-invalid', String(isMarkedWrong(index)));

    const notesElement = cell.lastChild;
    const showNotes = value === 0;
    for (let digit = 1; digit <= SIZE; digit++) {
      notesElement.children[digit - 1].textContent = showNotes && hasNote(index, digit) ? String(digit) : '';
    }
    cell.setAttribute('aria-label', describeCell(index));
  }

  function renderHighlights() {
    const selected = game.selected;
    const selectedValue = game.values[selected];
    // The sticky digit, when set, drives the "same number" highlighting.
    const highlightDigit = (game.activeDigit !== ERASE_TOOL && game.activeDigit) || selectedValue;
    const row = getRow(selected);
    const column = getColumn(selected);
    const box = getBox(selected);

    for (let index = 0; index < CELL_COUNT; index++) {
      const cell = cellElements[index];
      const related = index !== selected && (getRow(index) === row || getColumn(index) === column || getBox(index) === box);
      const sameValue = highlightDigit !== 0 && index !== selected && game.values[index] === highlightDigit;
      // Visible mistakes: flag wrong values clashing with a peer. Hidden mistakes: flag any
      // duplicate in a row/column/box, which is a rule violation the player can see anyway.
      const duplicate = selectedValue !== 0 && related && game.values[index] === selectedValue;
      const conflict = duplicate && (!settings.showMistakes || isWrong(index) || isWrong(selected));

      cell.classList.toggle('cell--selected', index === selected);
      cell.classList.toggle('cell--related', related);
      cell.classList.toggle('cell--same', sameValue);
      cell.classList.toggle('cell--conflict', conflict);

      const notes = cell.lastChild.children;
      for (let digit = 1; digit <= SIZE; digit++) {
        notes[digit - 1].classList.toggle('cell__note--match', digit === highlightDigit);
      }
    }
  }

  function renderControls() {
    const canPlay = isActive();
    elements.notesButton.setAttribute('aria-pressed', String(game.notesMode));
    elements.undoButton.disabled = !canPlay || game.history.length === 0;
    elements.eraseButton.disabled = !canPlay;
    elements.eraseButton.classList.toggle('is-active', game.activeDigit === ERASE_TOOL);
    elements.hintButton.disabled = !canPlay;
    elements.notesButton.disabled = !canPlay;

    numberButtons.forEach((button, i) => {
      const digit = i + 1;
      const remaining = SIZE - countPlaced(digit);
      button.querySelector('.number-button__count').textContent = remaining > 0 ? String(remaining) : '';
      button.setAttribute('aria-label', I18n.t('enterNumber', { digit, count: remaining }));
      button.disabled = !canPlay || remaining === 0;
      button.setAttribute('aria-pressed', String(game.activeDigit === digit));
      button.classList.toggle('number-button--notes', game.notesMode);
    });
    renderBoardCursor();
  }

  /* ---------------------------------------------------------------------- */
  /* Board cursor & mouse wheel                                             */
  /* ---------------------------------------------------------------------- */

  const CURSOR_SIZE = 32;
  const WHEEL_STEP_THRESHOLD = 40;
  const WHEEL_IDLE_RESET_MS = 250;
  const cursorCache = new Map();
  let wheelAccumulator = 0;
  let wheelLastTime = 0;

  /** SVG markup of the cursor content, drawn on a 32×32 viewBox and output at `pixelSize`. */
  function buildCursorSvg(digit, notesMode, fill, text, pixelSize) {
    const center = CURSOR_SIZE / 2;
    const open = `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelSize}" height="${pixelSize}" viewBox="0 0 ${CURSOR_SIZE} ${CURSOR_SIZE}" shape-rendering="geometricPrecision">`;

    if (digit === ERASE_TOOL) {
      // Eraser badge drawn with solid shapes (no thin strokes) so it stays crisp when rasterized.
      return open
        + `<circle cx="${center}" cy="${center}" r="14" fill="#dc2626"/>`
        + `<circle cx="${center}" cy="${center}" r="14" fill="none" stroke="#ffffff" stroke-width="2"/>`
        + `<g transform="rotate(-40 ${center} ${center})">`
        + '<rect x="7" y="11.5" width="18" height="9" rx="2.5" fill="#ffffff"/>'
        + '<rect x="7" y="11.5" width="7" height="9" rx="2.5" fill="#fecaca"/>'
        + '<rect x="12" y="11.5" width="2" height="9" fill="#fecaca"/>'
        + '</g>'
        + '</svg>';
    }

    const circle = notesMode
      ? `<circle cx="${center}" cy="${center}" r="13" fill="${text}" stroke="${fill}" stroke-width="2.5" stroke-dasharray="4 3"/>`
      : `<circle cx="${center}" cy="${center}" r="13" fill="${fill}" stroke="${text}" stroke-width="2"/>`;
    return open
      + circle
      + `<text x="${center}" y="${center}" dy="0.36em" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="${notesMode ? 14 : 17}" font-weight="700" fill="${notesMode ? fill : text}">${digit}</text>`
      + '</svg>';
  }

  const svgUrl = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

  /**
   * Browsers rasterize cursor images to a bitmap at 1x, which looks jagged on high-DPI screens.
   * `image-set()` also provides a 2x bitmap source so the cursor stays sharp; the plain URL is the fallback.
   */
  const IMAGE_SET_FUNCTION = (() => {
    const probe = 'url("data:image/svg+xml,") 1x';
    if (CSS.supports('cursor', `image-set(${probe}) 0 0, pointer`)) return 'image-set';
    if (CSS.supports('cursor', `-webkit-image-set(${probe}) 0 0, pointer`)) return '-webkit-image-set';
    return null;
  })();

  /** Builds the CSS cursor value showing `digit` (or the eraser): filled badge for numbers, dashed outline for notes mode. */
  function createDigitCursor(digit, notesMode, fill, text) {
    const key = `${digit}|${notesMode}|${fill}|${text}`;
    if (cursorCache.has(key)) return cursorCache.get(key);

    const center = CURSOR_SIZE / 2;
    const standard = svgUrl(buildCursorSvg(digit, notesMode, fill, text, CURSOR_SIZE));
    const image = IMAGE_SET_FUNCTION
      ? `${IMAGE_SET_FUNCTION}(${standard} 1x, ${svgUrl(buildCursorSvg(digit, notesMode, fill, text, CURSOR_SIZE * 2))} 2x)`
      : standard;
    const value = `${image} ${center} ${center}, pointer`;
    cursorCache.set(key, value);
    return value;
  }

  /** Shows the active digit as mouse cursor while hovering the board. */
  function renderBoardCursor() {
    if (!game || !game.activeDigit || !isActive()) {
      elements.board.style.removeProperty('--digit-cursor');
      return;
    }
    const styles = getComputedStyle(document.documentElement);
    const fill = styles.getPropertyValue('--color-primary').trim() || '#4f46e5';
    const text = styles.getPropertyValue('--color-on-primary').trim() || '#ffffff';
    elements.board.style.setProperty('--digit-cursor', createDigitCursor(game.activeDigit, game.notesMode, fill, text));
  }

  /** Digits that can still be placed (all nine cells not yet filled). */
  function getSelectableDigits() {
    const digits = [];
    for (let digit = 1; digit <= SIZE; digit++) {
      if (countPlaced(digit) < SIZE) digits.push(digit);
    }
    return digits;
  }

  /** Mouse wheel over the board cycles the digits and, last, the erase tool: down = next, up = previous. */
  function handleBoardWheel(event) {
    if (!isActive() || event.ctrlKey) return; // Ctrl + wheel stays browser zoom
    event.preventDefault();

    // Normalize line/page deltas to pixels and accumulate, so touchpads don't skip digits.
    const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * 400 : event.deltaY;
    const isNewGesture = event.timeStamp - wheelLastTime > WHEEL_IDLE_RESET_MS;
    wheelLastTime = event.timeStamp;
    if (isNewGesture || Math.sign(delta) !== Math.sign(wheelAccumulator)) wheelAccumulator = 0;
    wheelAccumulator += delta;
    if (Math.abs(wheelAccumulator) < WHEEL_STEP_THRESHOLD) return;
    const direction = Math.sign(wheelAccumulator);
    wheelAccumulator = 0;

    const digits = [...getSelectableDigits(), ERASE_TOOL];
    const currentIndex = digits.indexOf(game.activeDigit);
    let nextIndex;
    if (currentIndex === -1) {
      nextIndex = direction > 0 ? 0 : digits.length - 1;
    } else {
      nextIndex = (currentIndex + direction + digits.length) % digits.length;
    }
    // No screen reader announcement: scrolling would flood the live region.
    setActiveDigit(digits[nextIndex], false);
  }

  function renderStatus() {
    elements.difficultyValue.textContent = I18n.t(game.difficulty);
    elements.difficultyValue.dataset.difficulty = game.difficulty;
    elements.mistakesValue.textContent = settings.showMistakes ? `${game.mistakes}/${MAX_MISTAKES}` : '—';
    elements.mistakesValue.classList.toggle('is-danger', settings.showMistakes && game.mistakes > 0);
    elements.showMistakesToggle.checked = settings.showMistakes;
    elements.hintsValue.textContent = String(game.hintsUsed);

    const paused = game.status === GameStatus.paused;
    elements.pauseOverlay.hidden = !paused;
    elements.board.classList.toggle('board--hidden', paused);
    elements.board.setAttribute('aria-hidden', String(paused));
    elements.pauseButton.classList.toggle('is-paused', paused);
    elements.pauseButton.disabled = game.status === GameStatus.won || game.status === GameStatus.lost;
    const pauseLabel = I18n.t(paused ? 'resume' : 'pause');
    elements.pauseButton.setAttribute('aria-label', pauseLabel);
    elements.pauseButton.title = pauseLabel;

    renderTimer();
    renderControls();
  }

  function renderTimer() {
    elements.timerValue.textContent = formatTime(game.elapsedSeconds);
    elements.timerValue.setAttribute('datetime', `PT${game.elapsedSeconds}S`);
  }

  function renderAfterChange(changes) {
    new Set(changes.map((change) => change.index)).forEach(renderCell);
    renderHighlights();
    renderStatus();
  }

  function renderAll() {
    for (let index = 0; index < CELL_COUNT; index++) {
      cellElements[index].tabIndex = -1;
      cellElements[index].setAttribute('aria-selected', 'false');
      renderCell(index);
    }
    cellElements[game.selected].tabIndex = 0;
    cellElements[game.selected].setAttribute('aria-selected', 'true');
    renderHighlights();
    renderStatus();
  }

  function flashCells(indexes) {
    indexes.forEach((index, order) => {
      const cell = cellElements[index];
      cell.classList.remove('cell--flash');
      cell.style.setProperty('--flash-delay', `${(order % SIZE) * 30}ms`);
      // Force reflow so the animation restarts when re-applied.
      void cell.offsetWidth;
      cell.classList.add('cell--flash');
    });
    window.setTimeout(() => indexes.forEach((index) => cellElements[index].classList.remove('cell--flash')), 1200);
  }

  /** Returns the index of a peer cell already holding `digit`, or -1 when the move is allowed. */
  function findBlockingCell(index, digit) {
    return PEERS[index].find((peer) => game.values[peer] === digit) ?? -1;
  }

  /** Translation key describing which unit the two cells share (row takes precedence). */
  function getSharedUnitKey(index, other) {
    if (getRow(index) === getRow(other)) return 'digitInRow';
    if (getColumn(index) === getColumn(other)) return 'digitInColumn';
    return 'digitInBox';
  }

  function pulseBlockingCell(index) {
    const cell = cellElements[index];
    window.clearTimeout(Number(cell.dataset.blockingTimeout));
    cell.classList.add('cell--blocking');
    cell.dataset.blockingTimeout = String(window.setTimeout(() => cell.classList.remove('cell--blocking'), 1200));
  }

  function shakeCell(index) {
    const cell = cellElements[index];
    cell.classList.remove('cell--shake');
    void cell.offsetWidth;
    cell.classList.add('cell--shake');
  }

  /** Sends a message to screen readers through the polite live region. */
  function announce(message) {
    window.clearTimeout(announceTimeoutId);
    elements.liveRegion.textContent = '';
    announceTimeoutId = window.setTimeout(() => { elements.liveRegion.textContent = message; }, 50);
  }

  /* ---------------------------------------------------------------------- */
  /* Theme & language                                                       */
  /* ---------------------------------------------------------------------- */

  function getActiveTheme() {
    const explicit = document.documentElement.dataset.theme;
    if (explicit) return explicit;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function renderThemeToggle() {
    const theme = getActiveTheme();
    elements.themeToggle.setAttribute('aria-label', I18n.t(theme === 'dark' ? 'switchToLight' : 'switchToDark'));
    elements.themeToggle.title = elements.themeToggle.getAttribute('aria-label');
    document.querySelector('meta[name="theme-color"]').setAttribute('content', theme === 'dark' ? '#0f1320' : '#4f46e5');
    renderBoardCursor();
  }

  function toggleTheme() {
    const next = getActiveTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(STORAGE_KEYS.theme, next);
    } catch {
      // Theme will not persist without storage.
    }
    renderThemeToggle();
  }

  /* ---------------------------------------------------------------------- */
  /* Language picker (button + listbox, WAI-ARIA "select-only combobox")    */
  /* ---------------------------------------------------------------------- */

  const languageOptionId = (code) => `language-option-${code}`;
  const getLanguageOptions = () => [...elements.languageList.querySelectorAll('[role="option"]')];

  function renderLanguagePicker() {
    const current = I18n.getLanguage();
    const language = I18n.getSupportedLanguages().find(({ code }) => code === current);
    elements.languageFlag.src = `images/flags/${language.code}.svg`;
    elements.languageName.textContent = language.name;
    elements.languageName.lang = language.code;
    elements.languageButton.setAttribute('aria-label', `${I18n.t('language')}: ${language.name}`);
    elements.languageButton.title = I18n.t('language');
    getLanguageOptions().forEach((option) => {
      option.setAttribute('aria-selected', String(option.dataset.code === current));
    });
  }

  function populateLanguagePicker() {
    I18n.getSupportedLanguages().forEach(({ code, name }) => {
      const option = document.createElement('li');
      option.id = languageOptionId(code);
      option.className = 'language-option';
      option.setAttribute('role', 'option');
      option.dataset.code = code;
      option.lang = code;

      const flag = document.createElement('img');
      flag.className = 'language-flag';
      flag.src = `images/flags/${code}.svg`;
      flag.width = 28;
      flag.height = 20;
      flag.alt = '';

      const text = document.createElement('span');
      text.textContent = name;

      option.append(flag, text);
      elements.languageList.appendChild(option);
    });
    renderLanguagePicker();
  }

  const isLanguageListOpen = () => !elements.languageList.hidden;

  /** Moves the visual/keyboard highlight inside the open list. */
  function highlightLanguageOption(option) {
    getLanguageOptions().forEach((item) => item.classList.toggle('is-highlighted', item === option));
    elements.languageList.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({ block: 'nearest' });
  }

  function openLanguageList() {
    elements.languageList.hidden = false;
    elements.languageButton.setAttribute('aria-expanded', 'true');
    highlightLanguageOption(document.getElementById(languageOptionId(I18n.getLanguage())));
    elements.languageList.focus();
  }

  function closeLanguageList(restoreFocus = true) {
    if (!isLanguageListOpen()) return;
    elements.languageList.hidden = true;
    elements.languageButton.setAttribute('aria-expanded', 'false');
    elements.languageList.removeAttribute('aria-activedescendant');
    if (restoreFocus) elements.languageButton.focus();
  }

  function chooseLanguage(code) {
    closeLanguageList();
    // Apply the new language after the list has closed, outside the current input event.
    if (code !== I18n.getLanguage()) window.setTimeout(() => I18n.setLanguage(code), 0);
  }

  function handleLanguageListKeyDown(event) {
    const options = getLanguageOptions();
    const currentIndex = options.findIndex((option) => option.id === elements.languageList.getAttribute('aria-activedescendant'));
    let nextIndex = currentIndex;

    switch (event.key) {
      case 'ArrowDown': nextIndex = Math.min(options.length - 1, currentIndex + 1); break;
      case 'ArrowUp': nextIndex = Math.max(0, currentIndex - 1); break;
      case 'Home': nextIndex = 0; break;
      case 'End': nextIndex = options.length - 1; break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (options[currentIndex]) chooseLanguage(options[currentIndex].dataset.code);
        return;
      case 'Escape':
        event.preventDefault();
        closeLanguageList();
        return;
      case 'Tab':
        closeLanguageList(false);
        return;
      default:
        return;
    }
    event.preventDefault();
    highlightLanguageOption(options[nextIndex]);
  }

  function bindLanguagePickerEvents() {
    elements.languageButton.addEventListener('click', () => {
      if (isLanguageListOpen()) closeLanguageList();
      else openLanguageList();
    });
    elements.languageButton.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        openLanguageList();
      }
    });
    elements.languageList.addEventListener('keydown', handleLanguageListKeyDown);
    elements.languageList.addEventListener('click', (event) => {
      const option = event.target.closest('[role="option"]');
      if (option) chooseLanguage(option.dataset.code);
    });
    elements.languageList.addEventListener('mousemove', (event) => {
      const option = event.target.closest('[role="option"]');
      if (option) highlightLanguageOption(option);
    });
    document.addEventListener('pointerdown', (event) => {
      if (isLanguageListOpen() && !elements.languagePicker.contains(event.target)) closeLanguageList(false);
    });
  }

  /* ---------------------------------------------------------------------- */
  /* Dialogs                                                                */
  /* ---------------------------------------------------------------------- */

  function openDialog(dialog) {
    if (dialog.open) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  function openNewGameDialog() {
    const current = game ? game.difficulty : DEFAULT_DIFFICULTY;
    const radio = elements.newGameDialog.querySelector(`input[value="${current}"]`);
    if (radio) radio.checked = true;
    if (game && game.status === GameStatus.playing) {
      game.status = GameStatus.paused;
      elements.newGameDialog.dataset.resumeOnCancel = 'true';
      renderStatus();
    }
    openDialog(elements.newGameDialog);
    if (radio) radio.focus();
  }

  function isAnyDialogOpen() {
    return elements.newGameDialog.open || elements.resultDialog.open;
  }

  /* ---------------------------------------------------------------------- */
  /* Event handling                                                         */
  /* ---------------------------------------------------------------------- */

  function handleBoardKeyDown(event) {
    if (!isActive()) return;
    const moves = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1]
    };
    if (moves[event.key]) {
      event.preventDefault();
      moveSelection(...moves[event.key]);
      return;
    }
    if ((event.key === 'Enter' || event.key === ' ') && event.target.classList.contains('cell')) {
      // Keyboard equivalent of clicking the cell.
      event.preventDefault();
      handleCellClick(game.selected);
      return;
    }
    const row = getRow(game.selected);
    if (event.key === 'Home') {
      event.preventDefault();
      selectCell(event.ctrlKey ? 0 : row * SIZE);
    } else if (event.key === 'End') {
      event.preventDefault();
      selectCell(event.ctrlKey ? CELL_COUNT - 1 : row * SIZE + SIZE - 1);
    }
  }

  function handleGlobalKeyDown(event) {
    if (!game || isAnyDialogOpen()) return;
    const target = event.target;
    if (target.closest('.language-picker')) return;
    if (target instanceof HTMLSelectElement || target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;

    const key = event.key;
    const hasModifier = event.ctrlKey || event.metaKey;

    if (hasModifier && key.toLowerCase() === 'z') {
      event.preventDefault();
      undo();
      return;
    }
    if (hasModifier || event.altKey) return;

    if (/^[1-9]$/.test(key)) {
      event.preventDefault();
      if (!isActive()) return;
      setActiveDigit(Number(key), false);
      inputDigit(Number(key));
      awaitingDigit = game.notesMode && isEditable(game.selected);
    } else if (key === 'Escape') {
      setActiveDigit(0);
    } else if (key === 'Backspace' || key === 'Delete' || key === '0') {
      event.preventDefault();
      eraseCell();
    } else if (key.toLowerCase() === 'n') {
      toggleNotesMode();
    } else if (key.toLowerCase() === 'h') {
      useHint();
    } else if (key.toLowerCase() === 'p') {
      togglePause();
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Printing                                                               */
  /* ---------------------------------------------------------------------- */

  /** Fills the print-only sheet with the initial numbers of the puzzle (never the player's entries). */
  function renderPrintSheet() {
    if (!game) return;
    const fragment = document.createDocumentFragment();
    for (let index = 0; index < CELL_COUNT; index++) {
      const cell = document.createElement('div');
      cell.className = 'print-cell';
      if (getColumn(index) % 3 === 2 && getColumn(index) < SIZE - 1) cell.classList.add('print-cell--box-end-column');
      if (getRow(index) % 3 === 2 && getRow(index) < SIZE - 1) cell.classList.add('print-cell--box-end-row');
      if (game.puzzle[index]) cell.textContent = String(game.puzzle[index]);
      fragment.appendChild(cell);
    }
    elements.printGrid.replaceChildren(fragment);
    elements.printMeta.textContent = `${I18n.t(game.difficulty)} · ${new Date().toLocaleDateString(I18n.getLanguage())}`;
  }

  function printPuzzle() {
    renderPrintSheet();
    window.print();
  }

  function bindEvents() {
    elements.printButton.addEventListener('click', printPuzzle);
    // Also covers Ctrl+P and the browser's Print menu entry.
    window.addEventListener('beforeprint', renderPrintSheet);

    elements.board.addEventListener('click', (event) => {
      const cell = event.target.closest('.cell');
      if (cell) handleCellClick(Number(cell.dataset.index));
    });
    elements.board.addEventListener('keydown', handleBoardKeyDown);
    elements.board.addEventListener('wheel', handleBoardWheel, { passive: false });
    document.addEventListener('keydown', handleGlobalKeyDown);

    elements.numberPad.addEventListener('click', (event) => {
      const button = event.target.closest('.number-button');
      if (button) handleNumberPadClick(Number(button.dataset.digit));
    });

    elements.undoButton.addEventListener('click', undo);
    elements.eraseButton.addEventListener('click', eraseCell);
    elements.notesButton.addEventListener('click', toggleNotesMode);
    elements.hintButton.addEventListener('click', useHint);
    elements.pauseButton.addEventListener('click', togglePause);
    elements.resumeButton.addEventListener('click', togglePause);
    elements.newGameButton.addEventListener('click', openNewGameDialog);
    elements.themeToggle.addEventListener('click', toggleTheme);
    elements.showMistakesToggle.addEventListener('change', () => setShowMistakes(elements.showMistakesToggle.checked));

    bindLanguagePickerEvents();
    I18n.onChange(() => {
      renderLanguagePicker();
      renderThemeToggle();
      if (game) renderAll();
    });

    elements.newGameDialog.addEventListener('close', () => {
      const dialog = elements.newGameDialog;
      const shouldResume = dialog.dataset.resumeOnCancel === 'true';
      delete dialog.dataset.resumeOnCancel;

      if (dialog.returnValue === 'start') {
        const choice = dialog.querySelector('input[name="difficulty"]:checked');
        startNewGame(choice ? choice.value : DEFAULT_DIFFICULTY);
      } else if (shouldResume && game.status === GameStatus.paused) {
        game.status = GameStatus.playing;
        renderStatus();
        cellElements[game.selected].focus();
      }
      dialog.returnValue = '';
    });

    elements.resultDialog.addEventListener('close', () => {
      const action = elements.resultDialog.returnValue;
      elements.resultDialog.returnValue = '';
      if (action === 'restart') restartGame();
      else if (action === 'new') openNewGameDialog();
    });

    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', renderThemeToggle);
    window.addEventListener('pagehide', saveGame);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) saveGame();
    });
  }

  /* ---------------------------------------------------------------------- */
  /* Bootstrap                                                              */
  /* ---------------------------------------------------------------------- */

  function init() {
    I18n.init();
    populateLanguagePicker();
    buildBoard();
    buildNumberPad();
    renderThemeToggle();
    bindEvents();

    const saved = loadGame();
    if (saved) {
      game = saved;
      renderAll();
      startTimer();
      announce(I18n.t('gameRestored'));
    } else {
      startNewGame(DEFAULT_DIFFICULTY);
    }
  }

  init();
})();
