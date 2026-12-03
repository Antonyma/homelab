const CORNERS = ["tl", "tr", "bl", "br"] as const;

export function CornerMarks() {
  return (
    <>
      {CORNERS.map((corner) => (
        <span key={corner} aria-hidden="true" data-corner={corner} className={`corner corner--${corner}`} />
      ))}
    </>
  );
}
