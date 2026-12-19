import { cellsPath, type World } from "./world.ts";

/**
 * The board as one drawing: a field, and every live cell in a single path.
 * The cells are inset by their stroke, so neighbours read as separate cells.
 */
export function Board({ world }: { world: World }) {
  const { width, height, rows, generation, population } = world;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="block w-full rounded-md border border-border"
      style={{ background: "var(--muted)" }}
      role="img"
      aria-label={`Game of Life, generation ${generation}: ${population} of ${
        width * height
      } cells alive`}
    >
      <path
        d={cellsPath(rows)}
        fill="var(--chart-1)"
        stroke="var(--muted)"
        strokeWidth={0.12}
      />
    </svg>
  );
}
