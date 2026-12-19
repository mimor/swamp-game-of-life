import { expect, test } from "bun:test";
import { connectApp, createMockHost } from "@swamp-club/app-sdk";
import type { DataQueryReply } from "@swamp-club/app-sdk";
import { BOARD_QUERY, cellsPath, census, readWorld } from "./world.ts";

const BLINKER = {
  generation: 7,
  width: 5,
  height: 3,
  rule: "B3/S23",
  wrap: true,
  population: 3,
  start: "blinker",
  settled: true,
  resting: 6,
  rows: [".....", ".###.", "....."],
};

test("a stored board is read as it was written", () => {
  expect(readWorld(BLINKER)).toEqual(BLINKER);
});

test("a board without the marks of a settled world reads as one that evolves", () => {
  const { settled: _settled, resting: _resting, ...plain } = BLINKER;
  expect(readWorld(plain)).toEqual({ ...plain, settled: false, resting: 0 });
});

test("content that is not a board of its own size is no world", () => {
  expect(readWorld(null)).toBeNull();
  expect(readWorld("board")).toBeNull();
  expect(readWorld({ ...BLINKER, rows: [".....", ".###."] })).toBeNull();
  expect(readWorld({ ...BLINKER, rows: [".....", ".###", "....."] }))
    .toBeNull();
  expect(readWorld({ ...BLINKER, generation: "7" })).toBeNull();
  expect(readWorld({ ...BLINKER, wrap: undefined })).toBeNull();
});

test("a run of live cells is one rectangle and a dead board draws nothing", () => {
  expect(cellsPath(BLINKER.rows)).toBe("M1 1h3v1h-3z");
  expect(cellsPath(["#.#", ".#."])).toBe(
    "M0 0h1v1h-1zM2 0h1v1h-1zM1 1h1v1h-1z",
  );
  expect(cellsPath(["...", "..."])).toBe("");
});

test("the census runs oldest first and stops at the seed of this world", () => {
  expect(census([
    { generation: 2, population: 43 },
    { generation: 1, population: 39 },
    { generation: 0, population: 36 },
    { generation: 310, population: 5 },
    { generation: 309, population: 5 },
  ])).toEqual([
    { generation: 0, population: 36 },
    { generation: 1, population: 39 },
    { generation: 2, population: 43 },
  ]);
  expect(census([])).toEqual([]);
  expect(census([{ generation: 4, population: 9 }, "noise"])).toEqual([
    { generation: 4, population: 9 },
  ]);
});

// createMockHost stands in for the dashboard and refuses what app.yaml would
test("the board is read with data:read alone", async () => {
  const host = createMockHost({
    app: { capabilities: ["data:read"] },
    responses: {
      "data.query": { data: { results: [{ content: BLINKER }], total: 1 } },
    },
  });
  const { client } = await connectApp({}, host.port);
  const reply = await client.request<DataQueryReply>("data.query", BOARD_QUERY);
  expect(readWorld(reply.data.results[0].content)).toEqual(BLINKER);
});

test("the grant lets the app start nothing", async () => {
  const host = createMockHost({ app: { capabilities: ["data:read"] } });
  const { client } = await connectApp({}, host.port);
  let refusal: unknown = null;
  try {
    for await (
      const _event of client.modelMethodRunStream({
        modelIdOrName: "game-of-life",
        methodName: "seed",
      })
    ) {
      // a run that starts is the failure this test is for
    }
  } catch (error) {
    refusal = error;
  }
  expect(String(refusal)).toContain("may not run methods");
});
