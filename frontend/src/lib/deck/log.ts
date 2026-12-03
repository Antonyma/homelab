import { formatStamp } from "./format";

export type LogKind = "" | "ok" | "warn" | "err";

export type LogLine = {
  id: number;
  time: string;
  message: string;
  kind: LogKind;
};

export type LogDraft = { message: string; kind?: LogKind };

/** Same keyword heuristic as the legacy drawer. */
export function classifyLogLine(line: string): LogKind {
  if (/error|fatal|critical|panic|fallo/i.test(line)) return "err";
  if (/warn|403|unsupported|sin datos/i.test(line)) return "warn";
  if (/info|connected|accept|running|completado|sincronizado/i.test(line)) return "ok";
  return "";
}

export function parseLogText(text: string): string[] {
  const lines = String(text ?? "").split(/\r?\n/);
  while (lines.length && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

export function appendLogLine(
  previous: LogLine[],
  draft: LogDraft,
  at: Date = new Date(),
  max = 60,
): LogLine[] {
  const lastId = previous.length ? previous[previous.length - 1].id : 0;
  const next = [
    ...previous,
    {
      id: lastId + 1,
      time: formatStamp(at),
      message: draft.message,
      kind: draft.kind ?? "",
    },
  ];
  return next.length > max ? next.slice(next.length - max) : next;
}
