// Conway's Game of Life, as pure functions: the rule, one generation, and the
// boards a world can start from. Nothing here reads or writes;
// `game_of_life.ts` does.
//
// A board travels as rows of text, "#" for a live cell and "." for a dead
// one, so a stored board can be read with the eye.

/** A board of cells, as rows of text. */
export type Board = { width: number; height: number; rows: string[] };

/** For each count of live neighbours, 0 to 8: is a cell born, does it survive. */
export type Rule = { birth: boolean[]; survive: boolean[] };

const ALIVE = "#";
const DEAD = ".";

/** A rule in B/S notation: "B3/S23" is Conway's own. */
export function parseRule(text: string): Rule {
  const match = /^B([0-8]*)\/S([0-8]*)$/.exec(text);
  if (!match) {
    throw new Error(`"${text}" is not a rule in B/S notation, such as B3/S23`);
  }
  const counts = (digits: string) =>
    Array.from({ length: 9 }, (_, count) => digits.includes(String(count)));
  return { birth: counts(match[1]), survive: counts(match[2]) };
}

function decode(board: Board): Uint8Array {
  const { width, height, rows } = board;
  if (rows.length !== height || rows.some((row) => row.length !== width)) {
    throw new Error(`The board is not ${width} by ${height}`);
  }
  const cells = new Uint8Array(width * height);
  rows.forEach((row, y) => {
    for (let x = 0; x < width; x++) {
      if (row[x] === ALIVE) cells[y * width + x] = 1;
    }
  });
  return cells;
}

function encode(cells: Uint8Array, width: number, height: number): Board {
  const rows = Array.from({ length: height }, (_, y) => {
    let row = "";
    for (let x = 0; x < width; x++) {
      row += cells[y * width + x] ? ALIVE : DEAD;
    }
    return row;
  });
  return { width, height, rows };
}

/**
 * A short mark of a board: two boards with the same mark are, for the purpose
 * of noticing that a world repeats itself, the same board. FNV-1a over the rows.
 */
export function fingerprint(board: Board): string {
  let hash = 0x811c9dc5;
  for (const row of board.rows) {
    for (let i = 0; i < row.length; i++) {
      hash = Math.imul(hash ^ row.charCodeAt(i), 0x01000193);
    }
    hash = Math.imul(hash ^ 10, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/** How many cells of the board are alive. */
export function population(board: Board): number {
  return board.rows.reduce(
    (sum, row) => sum + row.split(ALIVE).length - 1,
    0,
  );
}

/**
 * The generation after this one. Every cell is judged against the board as it
 * was. With `wrap` the edges meet, so the board is a torus; without it,
 * everything beyond the edge is dead.
 */
export function next(board: Board, rule: Rule, wrap: boolean): Board {
  const { width, height } = board;
  const cells = decode(board);
  const born = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let neighbours = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          let nx = x + dx;
          let ny = y + dy;
          if (wrap) {
            nx = (nx + width) % width;
            ny = (ny + height) % height;
          } else if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
            continue;
          }
          neighbours += cells[ny * width + nx];
        }
      }
      const alive = cells[y * width + x] === 1;
      if (alive ? rule.survive[neighbours] : rule.birth[neighbours]) {
        born[y * width + x] = 1;
      }
    }
  }
  return encode(born, width, height);
}

/** The named starts, each as the rows of its smallest drawing. */
export const PATTERNS = {
  blinker: ["###"],
  glider: [".#.", "..#", "###"],
  "r-pentomino": [".##", "##.", ".#."],
  acorn: [".#.....", "...#...", "##..###"],
  "glider-gun": [
    "........................#...........",
    "......................#.#...........",
    "............##......##............##",
    "...........#...#....##............##",
    "##........#.....#...##..............",
    "##........#...#.##....#.#...........",
    "..........#.....#.......#...........",
    "...........#...#....................",
    "............##......................",
  ],
} as const;
/** The name of a start in {@link PATTERNS}. */
export type Pattern = keyof typeof PATTERNS;
/** Every name in {@link PATTERNS}. */
export const PATTERN_NAMES = Object.keys(PATTERNS) as Pattern[];

/** A board with the named pattern in its middle and nothing else. */
export function place(pattern: Pattern, width: number, height: number): Board {
  const drawing = PATTERNS[pattern];
  const tall = drawing.length;
  const wide = drawing[0].length;
  if (wide > width || tall > height) {
    throw new Error(
      `${pattern} is ${wide} by ${tall} and does not fit a board of ${width} by ${height}`,
    );
  }
  const left = Math.floor((width - wide) / 2);
  const top = Math.floor((height - tall) / 2);
  const cells = new Uint8Array(width * height);
  drawing.forEach((row, y) => {
    for (let x = 0; x < wide; x++) {
      if (row[x] === ALIVE) cells[(top + y) * width + left + x] = 1;
    }
  });
  return encode(cells, width, height);
}

/** Mulberry32: a small generator, so that a seed always gives the same soup. */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A board on which each cell is alive with the given chance. */
export function soup(
  width: number,
  height: number,
  density: number,
  seed: number,
): Board {
  const chance = random(seed);
  const cells = new Uint8Array(width * height);
  for (let i = 0; i < cells.length; i++) {
    if (chance() < density) cells[i] = 1;
  }
  return encode(cells, width, height);
}
