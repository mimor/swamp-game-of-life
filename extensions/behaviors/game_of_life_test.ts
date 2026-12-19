import {
  assertEquals,
  assertRejects,
  assertThrows,
} from "jsr:@std/assert@1.0.19";
import { advance, begin, behavior, type World } from "./game_of_life.ts";

const GLOBAL = {
  width: 8,
  height: 6,
  rule: "B3/S23",
  wrap: true,
  restartAfter: 3,
};
const SOUP = { pattern: "soup" as const, density: 0.3 };
const BLINKER = { ...SOUP, pattern: "blinker" as const };

/** The world after the given number of steps. */
function after(start: World, steps: number, global = GLOBAL): World {
  let world = start;
  for (let i = 0; i < steps; i++) world = advance(world, global, 1000 + i);
  return world;
}

Deno.test("a pattern starts the world at generation 0", () => {
  const world = begin(GLOBAL, BLINKER, 0);
  assertEquals(world.generation, 0);
  assertEquals(world.start, "blinker");
  assertEquals(world.origin, { pattern: "blinker", density: 0.3 });
  assertEquals(world.population, 3);
  assertEquals(world.rows[2], "..###...");
  assertEquals([world.settled, world.resting, world.recent.length], [
    false,
    0,
    1,
  ]);
});

Deno.test("a soup records the seed it was drawn from", () => {
  const given = begin(GLOBAL, { ...SOUP, seed: 7 }, 99);
  assertEquals(given.start, "soup density=0.3 seed=7");
  assertEquals(begin(GLOBAL, { ...SOUP, seed: 7 }, 12345).rows, given.rows);
  assertEquals(begin(GLOBAL, SOUP, 99).start, "soup density=0.3 seed=99");
});

Deno.test("a rule that cannot be read refuses the seed", () => {
  assertThrows(
    () => begin({ ...GLOBAL, rule: "conway" }, SOUP, 0),
    Error,
    "B/S notation",
  );
});

Deno.test("a step counts the generation and the population", () => {
  const start = begin(GLOBAL, BLINKER, 0);
  const world = advance(start, GLOBAL, 0);
  assertEquals(world.generation, 1);
  assertEquals(world.population, 3);
  assertEquals(world.start, "blinker");
  assertEquals(world.rows.map((row) => row[3]).join(""), ".###..");
  assertEquals(advance(world, GLOBAL, 0).rows, start.rows);
});

Deno.test("a step follows the rule the definition declares now", () => {
  const world = advance(
    begin(GLOBAL, BLINKER, 0),
    { ...GLOBAL, rule: "B/S" },
    0,
  );
  assertEquals(world.population, 0);
  assertEquals(world.rule, "B/S");
});

Deno.test("a definition of another size refuses the step", () => {
  assertThrows(
    () => advance(begin(GLOBAL, SOUP, 0), { ...GLOBAL, width: 9 }, 0),
    Error,
    "run seed",
  );
});

Deno.test("a world that goes round is settled from its first repeat on", () => {
  const start = begin(GLOBAL, BLINKER, 0);
  assertEquals(after(start, 1).settled, false);
  const back = after(start, 2);
  assertEquals([back.settled, back.resting], [true, 1]);
  assertEquals(after(start, 3).resting, 2);
});

Deno.test("a world that moves on is not settled", () => {
  const glider = begin({ ...GLOBAL, width: 30, height: 30 }, {
    ...SOUP,
    pattern: "glider",
  }, 0);
  const later = after(glider, 40, { ...GLOBAL, width: 30, height: 30 });
  assertEquals([later.settled, later.resting, later.recent.length], [
    false,
    0,
    16,
  ]);
});

Deno.test("a world that has rested long enough starts over the way it began", () => {
  const start = begin(GLOBAL, { ...SOUP, density: 0, seed: 1 }, 0);
  const rested = after(start, 3);
  assertEquals([rested.generation, rested.resting], [3, 3]);
  const anew = advance(rested, GLOBAL, 4242);
  assertEquals(anew.generation, 0);
  assertEquals(anew.start, "soup density=0 seed=4242");
  assertEquals([anew.settled, anew.resting], [false, 0]);
});

Deno.test("with restartAfter 0 a settled world rests for ever", () => {
  const never = { ...GLOBAL, restartAfter: 0 };
  const world = after(begin(never, BLINKER, 0), 50, never);
  assertEquals([world.generation, world.settled, world.resting], [
    50,
    true,
    49,
  ]);
});

/** A stand-in for what swamp hands a method: one stored board, and what was logged. */
function context(stored: World | null = null, global = GLOBAL) {
  const state = { stored, writes: 0, info: [] as string[] };
  return {
    state,
    globalArgs: global,
    signal: undefined as AbortSignal | undefined,
    logger: {
      info: (message: string) => void state.info.push(message),
      debug: () => {},
    },
    readResource: (_name: string) =>
      Promise.resolve(state.stored as Record<string, unknown> | null),
    writeResource: (
      spec: string,
      name: string,
      data: Record<string, unknown>,
    ) => {
      assertEquals([spec, name], ["board", "board"]);
      state.stored = data as World;
      state.writes++;
      return Promise.resolve({ name });
    },
  };
}

Deno.test("seed stores generation 0 and says so", async () => {
  const swamp = context();
  const result = await behavior.methods.seed.execute(BLINKER, swamp);
  assertEquals(result.dataHandles, [{ name: "board" }]);
  assertEquals(swamp.state.stored?.generation, 0);
  assertEquals(swamp.state.info.length, 1);
});

Deno.test("seed over a running world starts it over", async () => {
  const swamp = context(after(begin(GLOBAL, SOUP, 0), 5));
  await behavior.methods.seed.execute(BLINKER, swamp);
  assertEquals([swamp.state.stored?.generation, swamp.state.stored?.start], [
    0,
    "blinker",
  ]);
});

Deno.test("step stores the next generation of the stored board", async () => {
  const swamp = context(begin(GLOBAL, BLINKER, 0));
  await behavior.methods.step.execute({ pause: 0 }, swamp);
  assertEquals([swamp.state.stored?.generation, swamp.state.writes], [1, 1]);
  assertEquals(swamp.state.info, []);
});

Deno.test("step without a world refuses and stores nothing", async () => {
  const swamp = context();
  await assertRejects(
    () => behavior.methods.step.execute({ pause: 0 }, swamp),
    Error,
    "run seed",
  );
  assertEquals(swamp.state.writes, 0);
});

Deno.test("step on a stored board that is not one refuses and stores nothing", async () => {
  const swamp = context({ generation: 3 } as World);
  await assertRejects(() => behavior.methods.step.execute({ pause: 0 }, swamp));
  assertEquals(swamp.state.writes, 0);
});

Deno.test("step says once that the world came to rest, and that it started over", async () => {
  const swamp = context(begin(GLOBAL, BLINKER, 0));
  for (let i = 0; i < 5; i++) {
    await behavior.methods.step.execute({ pause: 0 }, swamp);
  }
  assertEquals(swamp.state.stored?.generation, 0);
  assertEquals(swamp.state.info.length, 2);
});

Deno.test("a step that is cancelled while it holds stores nothing", async () => {
  const swamp = context(begin(GLOBAL, BLINKER, 0));
  const control = new AbortController();
  swamp.signal = control.signal;
  const run = behavior.methods.step.execute({ pause: 30 }, swamp);
  control.abort(new Error("cancelled"));
  await assertRejects(() => run, Error, "cancelled");
  assertEquals(swamp.state.writes, 0);
});
