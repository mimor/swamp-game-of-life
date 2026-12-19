import { extent, max } from "d3-array";
import { scaleLinear } from "d3-scale";
import { area, line } from "d3-shape";
import { AXIS_GRID, AXIS_TEXT, useChartWidth } from "../charts/chart_parts.tsx";
import type { Census } from "./world.ts";

const HEIGHT = 140;
const MARGIN = { top: 8, right: 8, bottom: 22, left: 36 };

/** Live cells per stored generation. React owns the DOM; d3 does the scales. */
export function Population({ points }: { points: Census[] }) {
  const { ref, width } = useChartWidth();
  if (points.length < 2) {
    return (
      <p ref={ref} className="text-sm text-muted-foreground">
        The population is drawn from the second stored generation on.
      </p>
    );
  }
  const x = scaleLinear()
    .domain(extent(points, (point) => point.generation) as [number, number])
    .range([MARGIN.left, width - MARGIN.right]);
  const y = scaleLinear()
    .domain([0, max(points, (point) => point.population) ?? 1])
    .nice()
    .range([HEIGHT - MARGIN.bottom, MARGIN.top]);
  const generations = x.ticks(6).filter(Number.isInteger);

  return (
    <div ref={ref}>
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={`Live cells per generation, from generation ${
          points[0].generation
        } to ${points[points.length - 1].generation}`}
      >
        {y.ticks(4).map((tick) => (
          <g key={tick}>
            <line
              x1={MARGIN.left}
              x2={width - MARGIN.right}
              y1={y(tick)}
              y2={y(tick)}
              stroke={AXIS_GRID}
            />
            <text
              x={MARGIN.left - 6}
              y={y(tick) + 3}
              textAnchor="end"
              fontSize={10}
              fill={AXIS_TEXT}
            >
              {tick}
            </text>
          </g>
        ))}
        {generations.map((tick) => (
          <text
            key={tick}
            x={x(tick)}
            y={HEIGHT - 6}
            textAnchor="middle"
            fontSize={10}
            fill={AXIS_TEXT}
          >
            {tick}
          </text>
        ))}
        <path
          d={area<Census>()
            .x((point) => x(point.generation))
            .y0(y(0))
            .y1((point) => y(point.population))(points) ?? ""}
          fill="var(--chart-1)"
          opacity={0.15}
        />
        <path
          d={line<Census>()
            .x((point) => x(point.generation))
            .y((point) => y(point.population))(points) ?? ""}
          fill="none"
          stroke="var(--chart-1)"
          strokeWidth={1.5}
        />
      </svg>
    </div>
  );
}
