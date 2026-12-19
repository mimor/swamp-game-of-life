// What the app knows of the world: how to read a stored board and how to turn
// it into something to draw. No rule of the game is here; the
// `@mimor/game-of-life` behavior computes every generation and the app shows
// what it stored.

/** The behavior type whose data the app shows, whatever its definition is named. */
export const TYPE = "@mimor/game-of-life";

/** The newest stored board. */
export const BOARD_QUERY = {
  predicate: `modelType == "${TYPE}" && specName == "board" && version >= 0`,
  sort: { field: "createdAt", direction: "desc" as const },
  limit: 1,
};

/** Generation and population of the newest stored boards, newest first. */
export const HISTORY_QUERY = {
  predicate: `modelType == "${TYPE}" && specName == "board" && version >= 0`,
  select:
    '{"generation": attributes.generation, "population": attributes.population}',
  sort: { field: "createdAt", direction: "desc" as const },
  limit: 240,
};

export type World = {
  generation: number;
  width: number;
  height: number;
  rule: string;
  wrap: boolean;
  population: number;
  start: string;
  /** Whether the world has died out, stands still or goes round. */
  settled: boolean;
  /** For how many generations in a row it has been settled. */
  resting: number;
  rows: string[];
};

export type Census = { generation: number; population: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/** The stored board, or null when the content is not a board of its own size. */
export function readWorld(content: unknown): World | null {
  if (!isRecord(content)) return null;
  const { generation, width, height, rule, wrap, population, start, rows } =
    content;
  if (
    !isCount(generation) || !isCount(width) || !isCount(height) ||
    !isCount(population) || typeof rule !== "string" ||
    typeof wrap !== "boolean" || typeof start !== "string" ||
    !Array.isArray(rows) || rows.length !== height ||
    !rows.every((row) => typeof row === "string" && row.length === width)
  ) {
    return null;
  }
  return {
    generation,
    width,
    height,
    rule,
    wrap,
    population,
    start,
    settled: content.settled === true,
    resting: isCount(content.resting) ? content.resting : 0,
    rows,
  };
}

/**
 * Every live cell as a unit square, in one SVG path on a grid of one unit per
 * cell. A run of live cells in a row is one rectangle.
 */
export function cellsPath(rows: string[]): string {
  let path = "";
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== "#") continue;
      let end = x;
      while (row[end + 1] === "#") end++;
      path += `M${x} ${y}h${end - x + 1}v1h-${end - x + 1}z`;
      x = end;
    }
  });
  return path;
}

/**
 * The population of the world that is running now, oldest first: the stored
 * generations back to its seed, without those of the worlds before it.
 */
export function census(projected: unknown[]): Census[] {
  const trail: Census[] = [];
  for (const entry of projected) {
    if (!isRecord(entry)) break;
    const { generation, population } = entry;
    if (!isCount(generation) || !isCount(population)) break;
    const later = trail[trail.length - 1];
    if (later && generation >= later.generation) break;
    trail.push({ generation, population });
  }
  return trail.reverse();
}
