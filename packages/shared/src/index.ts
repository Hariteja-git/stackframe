export * from "./roles.js";
export * from "./canvas.js";
export * from "./schemas.js";
export * from "./mermaid.js";
export * from "./api-types.js";

/** Deterministic presence colour for a user id, drawn from a palette that reads on the paper canvas. */
export const PRESENCE_COLORS = ["#2F6FEB", "#D6336C", "#0C8F6A", "#B35C00", "#7048E8", "#0B7285", "#C2255C", "#5C7CFA"] as const;

export function presenceColor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) hash = (hash * 31 + userId.charCodeAt(i)) | 0;
  return PRESENCE_COLORS[Math.abs(hash) % PRESENCE_COLORS.length] ?? PRESENCE_COLORS[0];
}
