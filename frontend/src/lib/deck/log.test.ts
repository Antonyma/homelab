import { describe, expect, it } from "vitest";
import { appendLogLine, classifyLogLine, parseLogText } from "./log";

describe("classifyLogLine", () => {
  it("detects errors, warnings and healthy lines", () => {
    expect(classifyLogLine("ERROR: no such container")).toBe("err");
    expect(classifyLogLine("Fallo al detener Facturación")).toBe("err");
    expect(classifyLogLine("critical: boom")).toBe("err");
    expect(classifyLogLine("warning: disk almost full")).toBe("warn");
    expect(classifyLogLine("sin datos del agente")).toBe("warn");
    expect(classifyLogLine("Connected to Docker")).toBe("ok");
    expect(classifyLogLine("running healthcheck")).toBe("ok");
    expect(classifyLogLine("línea neutra")).toBe("");
  });
});

describe("parseLogText", () => {
  it("normalises CRLF and drops trailing blank lines", () => {
    expect(parseLogText("uno\r\ndos\n\n")).toEqual(["uno", "dos"]);
    expect(parseLogText("")).toEqual([]);
    expect(parseLogText("solo\n")).toEqual(["solo"]);
  });
});

describe("appendLogLine", () => {
  const at = new Date(2026, 0, 2, 9, 5, 7);

  it("adds a timestamped, identified line", () => {
    const lines = appendLogLine([], { message: "Panel iniciado", kind: "" }, at);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ id: 1, time: "09:05:07", message: "Panel iniciado", kind: "" });
  });

  it("keeps the most recent lines up to the cap", () => {
    let lines: ReturnType<typeof appendLogLine> = [];
    for (let index = 1; index <= 70; index += 1) {
      lines = appendLogLine(lines, { message: `evento ${index}`, kind: "" }, at);
    }
    expect(lines).toHaveLength(60);
    expect(lines[0].id).toBe(11);
    expect(lines[59].id).toBe(70);
  });
});
