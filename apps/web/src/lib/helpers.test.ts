import { describe, expect, it } from "vitest";
import { extractMentions } from "@stackframe/shared";
import { findFreeSpot } from "@/components/canvas/placement";
import type { AppNode } from "@/components/canvas/types";
import { encodeMentions } from "./mentions";
import { safeRedirect } from "./safe-redirect";

describe("safeRedirect", () => {
  it("keeps same-site paths", () => {
    expect(safeRedirect("/invite/abc")).toBe("/invite/abc");
    expect(safeRedirect("/app/ws?x=1")).toBe("/app/ws?x=1");
  });
  it("rejects external and protocol-relative destinations", () => {
    expect(safeRedirect("https://evil.example")).toBe("/app");
    expect(safeRedirect("//evil.example")).toBe("/app");
    expect(safeRedirect("/\\evil.example")).toBe("/app");
    expect(safeRedirect(null)).toBe("/app");
  });
});

describe("encodeMentions", () => {
  it("turns picked names into tokens the API understands", () => {
    const body = encodeMentions("@Ada Lovelace can you check this, cc @Ada", [
      { id: "u1", name: "Ada" },
      { id: "u2", name: "Ada Lovelace" },
    ]);
    expect(body).toBe("@[Ada Lovelace](u2) can you check this, cc @[Ada](u1)");
    expect(extractMentions(body).sort()).toEqual(["u1", "u2"]);
  });
  it("leaves text without picked mentions alone", () => {
    expect(encodeMentions("email me @ home", [])).toBe("email me @ home");
  });
});

describe("findFreeSpot", () => {
  const node = (id: string, x: number, y: number): AppNode => ({
    id,
    type: "service",
    position: { x, y },
    data: {},
    measured: { width: 240, height: 100 },
  });
  it("uses the requested spot when it is free", () => {
    expect(findFreeSpot({ x: 0, y: 0 }, [node("a", 1000, 1000)])).toEqual({ x: 0, y: 0 });
  });
  it("moves away from an occupied spot without overlapping", () => {
    const existing = [node("a", 0, 0)];
    const spot = findFreeSpot({ x: 0, y: 0 }, existing);
    const overlaps = spot.x < 240 + 24 && spot.x + 240 + 24 > 0 && spot.y < 100 + 24 && spot.y + 100 + 24 > 0;
    expect(overlaps).toBe(false);
  });
});
