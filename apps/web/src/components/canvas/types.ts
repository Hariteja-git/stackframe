import type { Edge, Node } from "@xyflow/react";
import type { EdgeData, NodeKind } from "@stackframe/shared";

export type AppNode = Node<Record<string, unknown>, NodeKind>;
export type AppEdge = Edge<EdgeData, "relation">;
