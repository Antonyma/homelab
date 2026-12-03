type SparklineProps = {
  data: number[];
  height?: number;
  secondary?: number[];
  label?: string;
  secondaryLabel?: string;
  /** Dominio vertical fijo (p. ej. [0, 100] para porcentajes); por defecto se ajusta a los datos. */
  domain?: readonly [number, number];
};

const finiteSeries = (values: number[] | undefined): number[] =>
  (values ?? []).filter((value) => typeof value === "number" && Number.isFinite(value));

const roundCoord = (value: number): string => String(Math.round(value * 10) / 10);

export function Sparkline({ data, height = 40, secondary, label, secondaryLabel, domain }: SparklineProps) {
  const primary = finiteSeries(data);
  const secondarySeries = finiteSeries(secondary);
  const allValues = [...primary, ...secondarySeries];

  if (allValues.length === 0) return null;

  // Both traces share one vertical domain so their relative levels are honest.
  const min = domain ? domain[0] : Math.min(...allValues);
  const max = domain ? domain[1] : Math.max(...allValues);
  const range = max - min || 1;

  const yFor = (value: number): number => {
    if (min === max) return 50;
    const clamped = Math.min(max, Math.max(min, value));
    return 100 - ((clamped - min) / range) * 100;
  };

  const pointsFor = (series: number[]): string | null => {
    if (series.length === 0) return null;
    // A single sample has no time span: draw a short flat stroke instead of NaN.
    if (series.length === 1) {
      const y = roundCoord(yFor(series[0]));
      return `40,${y} 60,${y}`;
    }
    return series
      .map((value, index) => `${roundCoord((index / (series.length - 1)) * 100)},${roundCoord(yFor(value))}`)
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
        aria-label={label ? `Historial de ${label}${secondaryLabel ? ` y ${secondaryLabel}` : ""}` : "Historial de métricas"}
      >
        {domain ? (
          <g className="sparkline__grid" aria-hidden="true">
            {[25, 50, 75].map((y) => (
              <line key={y} x1="0" x2="100" y1={y} y2={y} />
            ))}
          </g>
        ) : null}
        {primaryPoints ? (
          <polyline className="sparkline__line sparkline__line--cpu" fill="none" points={primaryPoints} />
        ) : null}
        {secondaryPoints ? (
          <polyline className="sparkline__line sparkline__line--ram" fill="none" points={secondaryPoints} />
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
