"use client";

import { LiveblocksProvider, RoomProvider, useOther } from "@liveblocks/react";
import { Cursors, type CursorsCursorProps } from "@liveblocks/react-flow";
import { Cursor } from "@liveblocks/react-ui";
import type { BoardDetail } from "@stackframe/shared";
import { publicEnv } from "@/lib/env";
import { useSession } from "@/lib/auth/session-context";
import { BoardEditor } from "./board-editor";
import { useLiveFlow, useLocalFlow } from "./board-flow";
import { useLiveCollab } from "./use-live-collab";
import "@liveblocks/react-ui/styles.css";
import "@liveblocks/react-flow/styles.css";

const noop = () => undefined;

/**
 * Chooses the collaboration backend for a board: Liveblocks when the server
 * has it configured (it then issues room tokens), otherwise single-user mode
 * that saves straight to the API.
 */
export function BoardRoom({ board }: { board: BoardDetail }) {
  if (board.realtime && board.roomId) return <LiveBoard board={board} roomId={board.roomId} />;
  return <LocalBoard board={board} />;
}

function LocalBoard({ board }: { board: BoardDetail }) {
  const flow = useLocalFlow(board.document);
  return <BoardEditor board={board} flow={flow} onRestored={noop} />;
}

function LiveBoard({ board, roomId }: { board: BoardDetail; roomId: string }) {
  const { getToken } = useSession();
  return (
    <LiveblocksProvider
      authEndpoint={async () => {
        const token = await getToken();
        const res = await fetch(`${publicEnv.apiUrl}/boards/${board.id}/liveblocks-auth`, {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.status === 401 || res.status === 403 || res.status === 404) {
          // Tell Liveblocks to stop retrying: this user may not join the room.
          return { error: "forbidden", reason: "You no longer have access to this board." };
        }
        if (!res.ok) throw new Error(`Liveblocks authorization failed (${res.status})`);
        return res.json();
      }}
      lostConnectionTimeout={5_000}
      // Bottom-right holds the zoom controls; bottom-left of the canvas is empty.
      badgeLocation="bottom-left"
    >
      <RoomProvider id={roomId} initialPresence={{ cursor: null, selectedNodeIds: [] }}>
        <LiveBoardInner board={board} />
      </RoomProvider>
    </LiveblocksProvider>
  );
}

function LiveBoardInner({ board }: { board: BoardDetail }) {
  const flow = useLiveFlow(board.document, board.role !== "EDITOR");
  const collab = useLiveCollab(board.id);
  if (!flow.ready) return <BoardLoading label="Connecting to the board…" />;
  return <BoardEditor board={board} flow={flow} collab={collab} overlay={<Cursors components={{ Cursor: NamedCursor }} />} onRestored={noop} />;
}

/**
 * A collaborator's cursor labelled with their name, in their presence colour.
 * Name and colour come from the room token the API issued (userInfo), so no
 * extra user lookup is needed.
 */
function NamedCursor({ connectionId }: CursorsCursorProps) {
  const info = useOther(connectionId, (other) => other.info as { name?: string; color?: string } | undefined);
  return <Cursor color={info?.color} label={info?.name} />;
}

export function BoardLoading({ label = "Opening board…" }: { label?: string }) {
  return (
    <div className="flex h-dvh flex-col bg-paper" aria-busy="true">
      <div className="h-12 border-b border-rule bg-surface" />
      <div className="graph-paper flex flex-1 items-center justify-center">
        <p className="flex items-center gap-2 rounded-[8px] border border-rule bg-surface px-4 py-2.5 text-[13px] text-graphite shadow-[var(--shadow-lift)]" role="status">
          <span className="size-2 animate-pulse rounded-full bg-marker-deep" aria-hidden />
          {label}
        </p>
      </div>
    </div>
  );
}
