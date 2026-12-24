// Global Liveblocks types for the board rooms.
declare global {
  interface Liveblocks {
    Presence: {
      /** Flow-space cursor position, managed by <Cursors />. */
      cursor: { x: number; y: number } | null;
      /** Node ids this user has selected, rendered as coloured rings for everyone else. */
      selectedNodeIds: string[];
    };
    UserMeta: {
      id: string;
      info: { name: string; avatar?: string; color: string };
    };
    RoomEvent:
      | { type: "comments.changed" }
      | { type: "decisions.changed" }
      | { type: "snapshots.changed" }
      | { type: "board.restored"; snapshotName: string; by: string }
      | { type: "board.updated" };
  }
}

export {};
