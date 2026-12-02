/**
 * SudokuEngine
 * Pure logic module: puzzle generation, solving and validation.
 * Boards are flat arrays of 81 integers (0 = empty cell, 1-9 = digit).
 */
const SudokuEngine = (() => {
  'use strict';

  const SIZE = 9;
  const CELL_COUNT = SIZE * SIZE;
  const FULL_MASK = 0x1ff;

  /** Target number of given clues for each difficulty level (min, max). */
  const DIFFICULTY_CLUES = Object.freeze({
    easy: [40, 45],
    medium: [32, 36],
    hard: [27, 31],
    expert: [22, 26]
  });

  const getRow = (index) => Math.floor(index / SIZE);
  const getColumn = (index) => index % SIZE;
  const getBox = (index) => Math.floor(getRow(index) / 3) * 3 + Math.floor(getColumn(index) / 3);

  /** Precomputed list of peers (same row, column or box) for every cell. */
  const PEERS = Array.from({ length: CELL_COUNT }, (_, index) => {
    const peers = [];
    for (let other = 0; other < CELL_COUNT; other++) {
      if (other === index) continue;
      if (getRow(other) === getRow(index) || getColumn(other) === getColumn(index) || getBox(other) === getBox(index)) {
        peers.push(other);
      }
    }
    return peers;
  });

  /** Precomputed cell indexes for every row, column and box. */
  const UNITS = {
    rows: Array.from({ length: SIZE }, (_, r) => Array.from({ length: SIZE }, (_, c) => r * SIZE + c)),
    columns: Array.from({ length: SIZE }, (_, c) => Array.from({ length: SIZE }, (_, r) => r * SIZE + c)),
    boxes: Array.from({ length: SIZE }, (_, b) => {
      const startRow = Math.floor(b / 3) * 3;
      const startColumn = (b % 3) * 3;
      const cells = [];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) cells.push((startRow + r) * SIZE + startColumn + c);
      }
      return cells;
    })
  };

  function shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  function randomInteger(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
  }

  function countBits(mask) {
    let count = 0;
    while (mask) {
      mask &= mask - 1;
      count++;
    }
    return count;
  }

  /**
   * Builds the bitmask search state for a board.
   * Returns null when the given digits already conflict with each other.
   */
  function createSearchState(board) {
    const state = {
      board: board.slice(),
      rows: new Array(SIZE).fill(0),
      columns: new Array(SIZE).fill(0),
      boxes: new Array(SIZE).fill(0)
    };
    for (let index = 0; index < CELL_COUNT; index++) {
      const value = state.board[index];
      if (!value) continue;
      const bit = 1 << (value - 1);
      const r = getRow(index);
      const c = getColumn(index);
      const b = getBox(index);
      if ((state.rows[r] | state.columns[c] | state.boxes[b]) & bit) return null;
      state.rows[r] |= bit;
      state.columns[c] |= bit;
      state.boxes[b] |= bit;
    }
    return state;
  }

  /**
   * Depth-first search using the "minimum remaining values" heuristic.
   * Stops as soon as `limit` solutions are found; when it stops, the board
   * inside `state` holds the last solution found.
   */
  function search(state, limit, randomize) {
    let bestIndex = -1;
    let bestMask = 0;
    let bestCount = SIZE + 1;

    for (let index = 0; index < CELL_COUNT; index++) {
      if (state.board[index]) continue;
      const mask = ~(state.rows[getRow(index)] | state.columns[getColumn(index)] | state.boxes[getBox(index)]) & FULL_MASK;
      const count = countBits(mask);
      if (count === 0) return 0;
      if (count < bestCount) {
        bestIndex = index;
        bestMask = mask;
        bestCount = count;
        if (count === 1) break;
      }
    }

    if (bestIndex === -1) return 1;

    const digits = [];
    for (let digit = 1; digit <= SIZE; digit++) {
      if (bestMask & (1 << (digit - 1))) digits.push(digit);
    }
    if (randomize) shuffle(digits);

    const r = getRow(bestIndex);
    const c = getColumn(bestIndex);
    const b = getBox(bestIndex);
    let found = 0;

    for (const digit of digits) {
      const bit = 1 << (digit - 1);
      state.board[bestIndex] = digit;
      state.rows[r] |= bit;
      state.columns[c] |= bit;
      state.boxes[b] |= bit;

      found += search(state, limit - found, randomize);
      if (found >= limit) return found;

      state.board[bestIndex] = 0;
      state.rows[r] &= ~bit;
      state.columns[c] &= ~bit;
      state.boxes[b] &= ~bit;
    }
    return found;
  }

  /** Counts solutions of a board, stopping at `limit`. */
  function countSolutions(board, limit = 2) {
    const state = createSearchState(board);
    return state ? search(state, limit, false) : 0;
  }

  /** Returns a solved copy of the board, or null when it has no solution. */
  function solve(board) {
    const state = createSearchState(board);
    if (!state) return null;
    return search(state, 1, false) === 1 ? state.board : null;
  }

  function generateSolvedBoard() {
    const state = createSearchState(new Array(CELL_COUNT).fill(0));
    search(state, 1, true);
    return state.board;
  }

  /**
   * Generates a puzzle with a unique solution for the requested difficulty.
   * Cells are removed in symmetric pairs for a classic, balanced look.
   */
  function generatePuzzle(difficulty = 'medium') {
    const [minClues, maxClues] = DIFFICULTY_CLUES[difficulty] || DIFFICULTY_CLUES.medium;
    const targetClues = randomInteger(minClues, maxClues);
    const solution = generateSolvedBoard();
    const puzzle = solution.slice();
    let clues = CELL_COUNT;

    // Only the first half (plus the center) is iterated; each index is paired with its mirror.
    const positions = shuffle(Array.from({ length: Math.ceil(CELL_COUNT / 2) }, (_, i) => i));

    for (const index of positions) {
      if (clues <= targetClues) break;
      const mirror = CELL_COUNT - 1 - index;
      const cells = index === mirror ? [index] : [index, mirror];
      const backup = cells.map((cell) => puzzle[cell]);
      cells.forEach((cell) => { puzzle[cell] = 0; });

      if (countSolutions(puzzle, 2) === 1) {
        clues -= cells.length;
      } else {
        cells.forEach((cell, i) => { puzzle[cell] = backup[i]; });
      }
    }

    // Symmetric removal can get stuck on harder levels: finish with single-cell removal.
    if (clues > targetClues) {
      for (const index of shuffle(Array.from({ length: CELL_COUNT }, (_, i) => i))) {
        if (clues <= targetClues) break;
        if (!puzzle[index]) continue;
        const backup = puzzle[index];
        puzzle[index] = 0;
        if (countSolutions(puzzle, 2) === 1) clues--;
        else puzzle[index] = backup;
      }
    }

    return { puzzle, solution, difficulty, clues };
  }

  /** True when every cell is filled and no unit contains duplicates. */
  function isSolved(board) {
    if (board.some((value) => !value)) return false;
    return createSearchState(board) !== null;
  }

  return Object.freeze({
    SIZE,
    CELL_COUNT,
    DIFFICULTIES: Object.freeze(Object.keys(DIFFICULTY_CLUES)),
    PEERS,
    UNITS,
    getRow,
    getColumn,
    getBox,
    generatePuzzle,
    countSolutions,
    solve,
    isSolved
  });
})();
