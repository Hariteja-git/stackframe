import type { AppNode } from "./types";

const SLOT = { width: 280, height: 150 };

/** Walks outward from `start` in a spiral of node-sized steps until it finds room. */
export function findFreeSpot(start: { x: number; y: number }, nodes: AppNode[]): { x: number; y: number } {
  const overlaps = (p: { x: number; y: number }) =>
    nodes.some((n) => {
      const w = n.measured?.width ?? n.width ?? 240;
      const h = n.measured?.height ?? n.height ?? 100;
      return p.x < n.position.x + w + 24 && p.x + 240 + 24 > n.position.x && p.y < n.position.y + h + 24 && p.y + 100 + 24 > n.position.y;
    });
  if (!overlaps(start)) return start;
  for (let ring = 1; ring <= 6; ring++) {
    for (let dy = -ring; dy <= ring; dy++) {
      for (let dx = -ring; dx <= ring; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const p = { x: start.x + dx * SLOT.width, y: start.y + dy * SLOT.height };
        if (!overlaps(p)) return p;
      }
    }
  }
  return { x: start.x + 32, y: start.y + 32 };
}
