import { assertEquals, assertThrows } from "jsr:@std/assert@1.0.19";
import {
  type Board,
  fingerprint,
  next,
  parseRule,
  PATTERN_NAMES,
  place,
  population,
  soup,
} from "./rules.ts";

const CONWAY = parseRule("B3/S23");

function board(...rows: string[]): Board {
  return { width: rows[0].length, height: rows.length, rows };
}

/** The board after the given number of generations. */
function after(start: Board, generations: number, wrap = false): Board {
  let current = start;
  for (let i = 0; i < generations; i++) current = next(current, CONWAY, wrap);
  return current;
}

Deno.test("a rule is read from B/S notation", () => {
  const { birth, survive } = parseRule("B36/S23");
  assertEquals(birth.flatMap((on, count) => on ? [count] : []), [3, 6]);
  assertEquals(survive.flatMap((on, count) => on ? [count] : []), [2, 3]);
});

Deno.test("anything else than B/S notation is refused", () => {
  for (const text of ["", "conway", "B3S23", "B9/S23", "S23/B3"]) {
    assertThrows(() => parseRule(text), Error, "B/S notation");
  }
});

Deno.test("a lone cell dies and an empty board stays empty", () => {
  const empty = board("...", "...", "...");
  assertEquals(after(board("...", ".#.", "..."), 1), empty);
  assertEquals(after(empty, 1), empty);
});

Deno.test("a block is a still life", () => {
  const block = board("....", ".##.", ".##.", "....");
  assertEquals(after(block, 1), block);
});

Deno.test("a cell with more than three neighbours dies", () => {
  assertEquals(
    after(board("###", "###", "###"), 1),
    board("#.#", "...", "#.#"),
  );
});

Deno.test("a blinker turns and turns back", () => {
  const flat = board(".....", ".....", ".###.", ".....", ".....");
  const upright = board(".....", "..#..", "..#..", "..#..", ".....");
  assertEquals(after(flat, 1), upright);
  assertEquals(after(flat, 2), flat);
});

Deno.test("a glider is one cell down and right after four generations", () => {
  const start = board(
    ".#....",
    "..#...",
    "###...",
    "......",
    "......",
    "......",
  );
  assertEquals(
    after(start, 4),
    board("......", "..#...", "...#..", ".###..", "......", "......"),
  );
});

Deno.test("with wrap a glider that leaves comes back where it began", () => {
  const start = place("glider", 6, 6);
  assertEquals(after(start, 24, true), start);
});

Deno.test("without wrap the cells beyond the edge are dead", () => {
  const start = board("###", "...", "...");
  assertEquals(after(start, 1, false), board(".#.", ".#.", "..."));
  assertEquals(after(start, 1, true), board("###", "###", "###"));
});

Deno.test("a board whose rows do not match its size is refused", () => {
  assertThrows(
    () => next({ width: 3, height: 2, rows: ["...", ".."] }, CONWAY, true),
    Error,
    "3 by 2",
  );
});

Deno.test("every pattern is placed whole, in the middle", () => {
  const cells = {
    blinker: 3,
    glider: 5,
    "r-pentomino": 5,
    acorn: 7,
    "glider-gun": 36,
  };
  for (const pattern of PATTERN_NAMES) {
    assertEquals(population(place(pattern, 64, 40)), cells[pattern], pattern);
  }
  assertEquals(place("blinker", 5, 3), board(".....", ".###.", "....."));
});

Deno.test("a pattern larger than the board is refused", () => {
  assertThrows(() => place("glider-gun", 20, 20), Error, "does not fit");
});

Deno.test("the glider gun fires its first glider within thirty generations", () => {
  assertEquals(population(after(place("glider-gun", 64, 40), 30)), 41);
});

Deno.test("a soup is the same for the same seed and holds the density", () => {
  assertEquals(soup(64, 40, 0.3, 7), soup(64, 40, 0.3, 7));
  const alive = population(soup(64, 40, 0.3, 7));
  assertEquals(alive > 600 && alive < 940, true, String(alive));
  assertEquals(population(soup(8, 8, 0, 1)), 0);
  assertEquals(population(soup(8, 8, 1, 1)), 64);
});

Deno.test("a fingerprint tells boards apart and knows a board again", () => {
  const flat = board(".....", ".....", ".###.", ".....", ".....");
  assertEquals(fingerprint(flat), fingerprint(after(flat, 2)));
  assertEquals(fingerprint(flat) === fingerprint(after(flat, 1)), false);
  assertEquals(
    fingerprint(board("#.", "..")) === fingerprint(board(".#", "..")),
    false,
  );
  assertEquals(/^[0-9a-f]{8}$/.test(fingerprint(flat)), true);
});
