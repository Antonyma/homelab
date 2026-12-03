type SparklineProps = {
  data: number[];
  height?: number;
  secondary?: number[];
  label?: string;
  secondaryLabel?: string;
};

const finiteSeries = (values: number[] | undefined): number[] =>
  (values ?? []).filter((value) => typeof value === "number" && Number.isFinite(value));

const roundCoord = (value: number): string => String(Math.round(value * 10) / 10);

export function Sparkline({
  data,
  height = 40,
  secondary,
  label,
  secondaryLabel,
}: SparklineProps) {
  const primary = finiteSeries(data);
  const secondarySeries = finiteSeries(secondary);
  const allValues = [...primary, ...secondarySeries];

  if (allValues.length === 0) return null;

  // Both traces share one vertical domain so their relative levels are honest.
  const min = Math.min(...allValues);
  const max = Math.max(...allValues);
  const range = max - min || 1;

  const yFor = (value: number): number => {
    if (min === max) return 50;
    return 100 - ((value - min) / range) * 100;
  };

  const pointsFor = (series: number[]): string | null => {
    if (series.length === 0) return null;

    // A single sample has no time span: draw a short flat stroke instead of
    // dividing by (length - 1) and emitting NaN coordinates.
    if (series.length === 1) {
      const y = roundCoord(yFor(series[0]));
      return `40,${y} 60,${y}`;
    }

    return series
      .map((value, index) => {
        const x = roundCoord((index / (series.length - 1)) * 100);
        return `${x},${roundCoord(yFor(value))}`;
      })
      .join(" ");
  };

  const primaryPoints = pointsFor(primary);
  const secondaryPoints = pointsFor(secondarySeries);
  const showLegend = Boolean(secondaryPoints && (label || secondaryLabel));

  return (
    <div className="sparkline">
      <svg
        className="sparkline__svg"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={{ height }}
        role="img"
        aria-label={label ? `${label}${secondaryLabel ? ` y ${secondaryLabel}` : ""}` : "Historial de métricas"}
      >
        {primaryPoints ? (
          <polyline
            className="sparkline__line sparkline__line--cpu"
            fill="none"
            points={primaryPoints}
          />
        ) : null}
        {secondaryPoints ? (
          <polyline
            className="sparkline__line sparkline__line--ram"
            fill="none"
            points={secondaryPoints}
          />
        ) : null}
      </svg>

      {showLegend ? (
        <div className="sparkline__legend">
          {label ? (
            <span className="sparkline__legend-item">
              <span className="sparkline__swatch sparkline__swatch--cpu" aria-hidden="true" />
              {label}
            </span>
          ) : null}
          {secondaryLabel ? (
            <span className="sparkline__legend-item">
              <span className="sparkline__swatch sparkline__swatch--ram" aria-hidden="true" />
              {secondaryLabel}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
