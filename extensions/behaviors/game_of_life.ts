/**
 * A world of Conway's Game of Life that lives in swamp. The board is swamp
 * data: `seed` writes generation 0, and every `step` reads the newest board
 * and writes the one after it, so each generation is a version of `board`.
 * A world that has come to rest starts over by itself. The rules are in
 * `_lib/rules.ts`; the `@mimor/game-of-life-tick` workflow is the clock; the
 * `@mimor/game-of-life` app only draws what is stored here.
 *
 * @module
 */
import { z } from "npm:zod@4.6.7";
import {
  fingerprint,
  next,
  parseRule,
  PATTERN_NAMES,
  place,
  population,
  soup,
} from "./_lib/rules.ts";

const GlobalArgsSchema = z.object({
  width: z.number().int().min(3).max(200).default(64).describe(
    "Cells across",
  ),
  height: z.number().int().min(3).max(200).default(40).describe("Cells down"),
  rule: z.string().default("B3/S23").describe(
    "The rule in B/S notation; B3/S23 is Conway's own",
  ),
  wrap: z.boolean().default(true).describe(
    "Whether the edges meet; without it everything beyond the edge is dead",
  ),
  restartAfter: z.number().int().min(0).max(10000).default(20).describe(
    "How many generations a world that has come to rest is left to be seen before a new one starts; 0 never starts one",
  ),
});
type GlobalArgs = z.infer<typeof GlobalArgsSchema>;

const STARTS = ["soup", ...PATTERN_NAMES] as const;

const OriginSchema = z.object({
  pattern: z.enum(STARTS).default("soup").describe(
    "What the world starts from: a random soup, or a named pattern in the middle",
  ),
  density: z.number().min(0).max(1).default(0.3).describe(
    "For a soup, the chance that a cell starts alive",
  ),
});

const SeedArgsSchema = OriginSchema.extend({
  seed: z.number().int().min(0).optional().describe(
    "For a soup, the number it is drawn from; the same number gives the same soup. Left out, the clock picks one",
  ),
});

const StepArgsSchema = z.object({
  pause: z.number().min(0).max(60).default(0).describe(
    "Seconds to hold before advancing, so that steps run one after the other keep a beat",
  ),
});

/** How many boards back a world is compared with, to notice that it repeats. */
const MEMORY = 16;

const BoardSchema = z.object({
  generation: z.number().int().min(0),
  width: z.number().int(),
  height: z.number().int(),
  rule: z.string(),
  wrap: z.boolean(),
  population: z.number().int().min(0),
  start: z.string().describe(
    "What generation 0 was: a pattern name, or the soup with its density and seed",
  ),
  origin: OriginSchema.describe(
    "How generation 0 was made, so that a world that starts over starts the same way",
  ),
  settled: z.boolean().describe(
    `Whether this board is one of the ${MEMORY} before it: the world has died out, stands still or goes round`,
  ),
  resting: z.number().int().min(0).describe(
    "For how many generations in a row the world has been settled",
  ),
  recent: z.array(z.string()).describe(
    `The fingerprints of the newest boards, this one last, at most ${MEMORY}`,
  ),
  rows: z.array(z.string()).describe(
    'One text per row, "#" for a live cell and "." for a dead one',
  ),
});
/** The world at one generation, as it is stored. */
export type World = z.infer<typeof BoardSchema>;

/** Generation 0 of a world with the given start. */
export function begin(
  globalArgs: GlobalArgs,
  args: z.infer<typeof SeedArgsSchema>,
  now: number,
): World {
  const { width, height, rule, wrap } = globalArgs;
  parseRule(rule);
  const { pattern, density } = args;
  const seed = args.seed ?? now % 4294967296;
  const board = pattern === "soup"
    ? soup(width, height, density, seed)
    : place(pattern, width, height);
  return {
    generation: 0,
    width,
    height,
    rule,
    wrap,
    population: population(board),
    start: pattern === "soup"
      ? `soup density=${density} seed=${seed}`
      : pattern,
    origin: { pattern, density },
    settled: false,
    resting: 0,
    recent: [fingerprint(board)],
    rows: board.rows,
  };
}

/**
 * The generation after the given one, or generation 0 of a new world when the
 * given one has rested for as long as the definition allows. The rule and the
 * wrap are those the definition declares now; the size is the stored board's
 * own, and a definition that declares another size asks for a new seed.
 *
 * A world counts as settled when its board is one of the sixteen before it.
 * That catches a dead world, a still one and every oscillator up to that
 * period; a lone glider crossing a wrapped board for ever is not caught.
 */
export function advance(
  world: World,
  globalArgs: GlobalArgs,
  now: number,
): World {
  const { width, height, rule, wrap, restartAfter } = globalArgs;
  if (world.width !== width || world.height !== height) {
    throw new Error(
      `The stored board is ${world.width} by ${world.height} and the definition declares ${width} by ${height}; run seed to start a world of that size`,
    );
  }
  if (restartAfter > 0 && world.settled && world.resting >= restartAfter) {
    return begin(globalArgs, world.origin, now);
  }
  const board = next(world, parseRule(rule), wrap);
  const mark = fingerprint(board);
  const settled = world.recent.includes(mark);
  return {
    ...world,
    generation: world.generation + 1,
    rule,
    wrap,
    population: population(board),
    settled,
    resting: settled ? world.resting + 1 : 0,
    recent: [...world.recent, mark].slice(-MEMORY),
    rows: board.rows,
  };
}

/** Resolves after the given seconds, or rejects as soon as the run is cancelled. */
function hold(seconds: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const cancel = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", cancel);
      resolve();
    }, seconds * 1000);
    signal?.addEventListener("abort", cancel, { once: true });
  });
}

type Log = (message: string, properties?: Record<string, unknown>) => void;

type Context = {
  globalArgs: GlobalArgs;
  signal?: AbortSignal;
  logger: { info: Log; debug: Log };
  readResource: (name: string) => Promise<Record<string, unknown> | null>;
  writeResource: (
    specName: string,
    name: string,
    data: Record<string, unknown>,
  ) => Promise<{ name: string }>;
};

/** The `@mimor/game-of-life` behavior type: one definition is one world. */
export const behavior = {
  type: "@mimor/game-of-life",
  version: "2026.12.20.1",
  globalArguments: GlobalArgsSchema,
  resources: {
    board: {
      description:
        "The world at one generation; every generation is a version of it",
      schema: BoardSchema,
      lifetime: "infinite",
      garbageCollection: 120,
    },
  },
  methods: {
    seed: {
      description:
        "Start the world over at generation 0, from a random soup or a named pattern",
      arguments: SeedArgsSchema,
      execute: async (
        args: z.infer<typeof SeedArgsSchema>,
        context: Context,
      ) => {
        const world = begin(context.globalArgs, args, Date.now());
        const handle = await context.writeResource("board", "board", world);
        context.logger.info(
          "Seeded a world of {width} by {height} from {start}: {population} cells alive",
          world,
        );
        return { dataHandles: [handle] };
      },
    },
    step: {
      description:
        "Advance the world by one generation: read the newest board, apply the rule, store the next. A world that has rested long enough starts over instead",
      arguments: StepArgsSchema,
      execute: async (
        args: z.infer<typeof StepArgsSchema>,
        context: Context,
      ) => {
        if (args.pause > 0) await hold(args.pause, context.signal);
        const stored = await context.readResource("board");
        if (!stored) {
          throw new Error("There is no world yet; run seed to start one");
        }
        const before = BoardSchema.parse(stored);
        const world = advance(before, context.globalArgs, Date.now());
        const handle = await context.writeResource("board", "board", world);
        // A tick is ninety steps a minute: the generation itself is debug, and
        // only what happens to a world once is worth a line at info.
        context.logger.debug(
          "Generation {generation}: {population} cells alive",
          world,
        );
        if (world.generation === 0) {
          context.logger.info(
            "The world rested for {resting} generations at generation {generation}; started a new one from {start}",
            {
              resting: before.resting,
              generation: before.generation,
              start: world.start,
            },
          );
        } else if (world.settled && !before.settled) {
          context.logger.info(
            "The world has come to rest at generation {generation} with {population} cells alive",
            world,
          );
        }
        return { dataHandles: [handle] };
      },
    },
  },
};
