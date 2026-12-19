import { useEffect } from "react";
import {
  useDataChanges,
  useRequest,
  useSwamp,
} from "@swamp-club/app-sdk/react";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@swamp-club/ui";
import { Board } from "./world/Board.tsx";
import { Population } from "./world/Population.tsx";
import {
  BOARD_QUERY,
  census,
  HISTORY_QUERY,
  readWorld,
  TYPE,
} from "./world/world.ts";

const FEED = { live: "Live", polling: "Polling", connecting: "Connecting" };

function Tile({ label, value }: { label: string; value: string | number }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-medium text-muted-foreground">
          {label}
        </CardTitle>
        <div className="text-2xl font-bold tabular-nums">{value}</div>
      </CardHeader>
    </Card>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

/**
 * A window on the world a `@mimor/game-of-life` behavior keeps. It reads the newest board
 * and reads it again whenever swamp stores another; it computes no generation
 * and starts nothing.
 */
export function App() {
  const { app, connected } = useSwamp();
  const board = useRequest("data.query", BOARD_QUERY);
  const history = useRequest("data.query", HISTORY_QUERY);
  const { version, mode } = useDataChanges({ types: [TYPE] });
  const refetchBoard = board.refetch;
  const refetchHistory = history.refetch;
  useEffect(() => {
    if (version > 0) {
      refetchBoard();
      refetchHistory();
    }
  }, [version, refetchBoard, refetchHistory]);

  const stored = board.data?.data.results[0];
  const world = stored ? readWorld(stored.content) : null;
  const projected = history.data?.data.projected;
  const points = census(projected?.shape === "map" ? projected.rows : []);

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-4 p-4">
      <header className="flex items-center justify-between">
        <h1 className="text-lg font-bold">{app.title}</h1>
        <Badge>{connected ? FEED[mode] : "Reconnecting"}</Badge>
      </header>
      {board.error !== null && <Notice>{board.error}</Notice>}
      {board.error === null && board.data === null && <Notice>Loading…</Notice>}
      {board.data !== null && stored === undefined && (
        <Notice>
          There is no world yet. Create a{" "}
          <code>{TYPE}</code> behavior and run its <code>seed</code> method.
        </Notice>
      )}
      {stored !== undefined && world === null && (
        <Notice>
          The stored board is not one this app can read; a newer{" "}
          <code>{TYPE}</code> behavior may have written it.
        </Notice>
      )}
      {world !== null && (
        <>
          <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Tile label="Generation" value={world.generation} />
            <Tile label="Live cells" value={world.population} />
            <Tile
              label="Rule"
              value={world.wrap ? world.rule : `${world.rule}, no wrap`}
            />
            <Tile label="Board" value={`${world.width} × ${world.height}`} />
          </section>
          <Board world={world} />
          <Notice>
            Started from {world.start}.
            {world.settled &&
              ` Settled for ${world.resting} ${
                world.resting === 1 ? "generation" : "generations"
              }.`}
          </Notice>
          <Card>
            <CardHeader>
              <CardTitle>Live cells per generation</CardTitle>
            </CardHeader>
            <CardContent>
              <Population points={points} />
            </CardContent>
          </Card>
        </>
      )}
    </main>
  );
}
