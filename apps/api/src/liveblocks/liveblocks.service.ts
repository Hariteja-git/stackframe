import { Inject, Injectable, Logger } from "@nestjs/common";
import { Liveblocks } from "@liveblocks/node";
import { mutateFlow, type MutableFlow } from "@liveblocks/react-flow/node";
import type { Edge, Node } from "@xyflow/react";
import type { UserProfile } from "@stackframe/database";
import { normalizeDocument, presenceColor, type BoardDocument, type BoardRole } from "@stackframe/shared";
import { ENV, type Env } from "../config/env.js";

/** Events broadcast to everyone in a board room. Mirrors the web app's RoomEvent type. */
export type BoardRoomEvent =
  | { type: "comments.changed" }
  | { type: "decisions.changed" }
  | { type: "snapshots.changed" }
  | { type: "board.restored"; snapshotName: string; by: string }
  | { type: "board.updated" };

const FLOW_STORAGE_KEY = "flow";

function writeDocument(flow: MutableFlow<Node, Edge>, doc: BoardDocument): void {
  flow.addNodes(doc.nodes.map((n) => ({ ...n, data: { ...n.data } })));
  flow.addEdges(
    doc.edges.map((e) => ({ ...e, sourceHandle: e.sourceHandle ?? null, targetHandle: e.targetHandle ?? null, data: { ...e.data } })),
  );
}

/**
 * Liveblocks integration: room authorization, server-side flow edits
 * (snapshot restore), and broadcast events. Disabled when no secret key is
 * configured, in which case boards run in single-user mode.
 */
@Injectable()
export class LiveblocksService {
  private readonly logger = new Logger(LiveblocksService.name);
  private readonly client: Liveblocks | null;
  private readonly knownRooms = new Set<string>();
  /** Rooms known to already hold a flow, so authorization can skip the storage check. */
  private readonly seededRooms = new Set<string>();

  constructor(@Inject(ENV) env: Env) {
    this.client = env.LIVEBLOCKS_SECRET_KEY ? new Liveblocks({ secret: env.LIVEBLOCKS_SECRET_KEY }) : null;
  }

  get enabled(): boolean {
    return this.client !== null;
  }

  roomId(boardId: string): string {
    return `stackframe:board:${boardId}`;
  }

  /**
   * Issues an access token for exactly one board room, scoped to the user's board role.
   * A room that has no flow yet is first seeded from the saved board, so clients never
   * have to write initial storage (viewers' read-only tokens couldn't).
   */
  async authorize(
    user: UserProfile,
    boardId: string,
    role: BoardRole,
    loadDocument: () => Promise<BoardDocument>,
  ): Promise<{ status: number; body: string }> {
    const client = this.requireClient();
    const roomId = this.roomId(boardId);
    await this.ensureRoom(roomId);
    await this.seedFlowIfEmpty(boardId, loadDocument);
    const session = client.prepareSession(user.id, {
      userInfo: { name: user.name, avatar: user.imageUrl ?? undefined, color: presenceColor(user.id) },
    });
    // Viewers may read storage and broadcast presence (cursors) but never write the flow.
    session.allow(roomId, role === "EDITOR" ? session.FULL_ACCESS : ["room:read", "room:presence:write"]);
    return session.authorize();
  }

  /** Reads the live flow from Liveblocks Storage, or null if the room has no flow yet. */
  async readFlow(boardId: string): Promise<BoardDocument | null> {
    const client = this.requireClient();
    let snapshot: { nodes: readonly unknown[]; edges: readonly unknown[] } | null = null;
    await this.ensureRoom(this.roomId(boardId));
    // A room nobody has opened yet has no flow; the PostgreSQL checkpoint is then authoritative.
    const storage = (await client.getStorageDocument(this.roomId(boardId), "json")) as Record<string, unknown> | null;
    if (!storage || !(FLOW_STORAGE_KEY in storage)) return null;
    await mutateFlow<Node, Edge>({ client, roomId: this.roomId(boardId), storageKey: FLOW_STORAGE_KEY }, (flow) => {
      const json = flow.toJSON();
      snapshot = { nodes: [...json.nodes], edges: [...json.edges] };
    });
    if (!snapshot) return null;
    return normalizeDocument(snapshot);
  }

  /** Replaces the live flow with `doc` in one storage mutation (used by snapshot restore). */
  async replaceFlow(boardId: string, doc: BoardDocument): Promise<void> {
    const client = this.requireClient();
    await this.ensureRoom(this.roomId(boardId));
    await mutateFlow<Node, Edge>({ client, roomId: this.roomId(boardId), storageKey: FLOW_STORAGE_KEY }, (flow) => {
      flow.removeEdges(flow.edges.map((e) => e.id));
      flow.removeNodes(flow.nodes.map((n) => n.id));
      writeDocument(flow, doc);
    });
    this.seededRooms.add(this.roomId(boardId));
  }

  /**
   * Writes the saved board into a room whose storage has no flow yet. Adding by ID
   * replaces, so two requests seeding the same room at once produce the same flow.
   */
  private async seedFlowIfEmpty(boardId: string, loadDocument: () => Promise<BoardDocument>): Promise<void> {
    const client = this.requireClient();
    const roomId = this.roomId(boardId);
    if (this.seededRooms.has(roomId)) return;
    const storage = (await client.getStorageDocument(roomId, "json")) as Record<string, unknown> | null;
    if (!storage || !(FLOW_STORAGE_KEY in storage)) {
      const doc = await loadDocument();
      await mutateFlow<Node, Edge>({ client, roomId, storageKey: FLOW_STORAGE_KEY }, (flow) => {
        if (flow.nodes.length === 0 && flow.edges.length === 0) writeDocument(flow, doc);
      });
    }
    this.seededRooms.add(roomId);
  }

  async broadcast(boardId: string, event: BoardRoomEvent): Promise<void> {
    if (!this.client) return;
    try {
      await this.client.broadcastEvent(this.roomId(boardId), event);
    } catch (error) {
      // Broadcasting is best-effort: clients also refetch on reconnect/focus.
      this.logger.debug(`broadcast to ${boardId} skipped: ${(error as Error).message}`);
    }
  }

  async deleteRoom(boardId: string): Promise<void> {
    if (!this.client) return;
    try {
      await this.client.deleteRoom(this.roomId(boardId));
    } catch (error) {
      this.logger.warn(`Could not delete Liveblocks room for board ${boardId}: ${(error as Error).message}`);
    }
    this.knownRooms.delete(this.roomId(boardId));
    this.seededRooms.delete(this.roomId(boardId));
  }

  private async ensureRoom(roomId: string): Promise<void> {
    if (this.knownRooms.has(roomId)) return;
    // Private by default: access is only ever granted through per-user tokens.
    await this.requireClient().getOrCreateRoom(roomId, { defaultAccesses: [] });
    this.knownRooms.add(roomId);
  }

  private requireClient(): Liveblocks {
    if (!this.client) throw new Error("Liveblocks is not configured (LIVEBLOCKS_SECRET_KEY is missing)");
    return this.client;
  }
}
