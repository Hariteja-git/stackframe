"use client";

import { useEventListener, useLostConnectionListener, useOthers, useSelf, useUpdateMyPresence } from "@liveblocks/react";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { toast } from "sonner";
import { keys } from "@/lib/queries";
import type { RemoteSelection } from "./canvas-context";

export interface Collaborator {
  connectionId: number;
  id: string;
  name: string;
  color: string;
  avatar?: string;
  isSelf: boolean;
}

export interface Collab {
  collaborators: Collaborator[];
  remoteSelections: Record<string, RemoteSelection[]>;
  setMySelection: (ids: string[]) => void;
}

/** Presence, shared selections and room events for a realtime board. */
export function useLiveCollab(boardId: string): Collab {
  const others = useOthers();
  const self = useSelf();
  const updatePresence = useUpdateMyPresence();
  const queryClient = useQueryClient();

  useEventListener(({ event }) => {
    switch (event.type) {
      case "comments.changed":
        void queryClient.invalidateQueries({ queryKey: keys.comments(boardId) });
        break;
      case "decisions.changed":
        void queryClient.invalidateQueries({ queryKey: keys.decisions(boardId) });
        break;
      case "snapshots.changed":
        void queryClient.invalidateQueries({ queryKey: keys.snapshots(boardId) });
        break;
      case "board.updated":
        void queryClient.invalidateQueries({ queryKey: keys.board(boardId) });
        break;
      case "board.restored":
        void queryClient.invalidateQueries({ queryKey: keys.snapshots(boardId) });
        toast(`${event.by} restored “${event.snapshotName}”`, {
          description: "The board now matches that snapshot. The previous state was saved to history.",
        });
        break;
    }
  });

  useLostConnectionListener((event) => {
    if (event === "lost") toast.warning("Connection lost. Reconnecting…", { id: "lb-connection" });
    if (event === "restored") toast.success("Back online. Changes are in sync.", { id: "lb-connection" });
    if (event === "failed") toast.error("Couldn't reconnect. Reload the page to keep editing.", { id: "lb-connection", duration: Infinity });
  });

  const collaborators = useMemo<Collaborator[]>(() => {
    const list: Collaborator[] = [];
    if (self) list.push({ connectionId: self.connectionId, id: self.id, ...self.info, isSelf: true });
    const seen = new Set(self ? [self.id] : []);
    for (const o of others) {
      if (seen.has(o.id)) continue; // one avatar per person even with several tabs open
      seen.add(o.id);
      list.push({ connectionId: o.connectionId, id: o.id, ...o.info, isSelf: false });
    }
    return list;
  }, [others, self]);

  const remoteSelections = useMemo(() => {
    const map: Record<string, RemoteSelection[]> = {};
    for (const o of others) {
      for (const nodeId of o.presence.selectedNodeIds ?? []) {
        (map[nodeId] ??= []).push({ name: o.info.name, color: o.info.color });
      }
    }
    return map;
  }, [others]);

  const setMySelection = useCallback((ids: string[]) => updatePresence({ selectedNodeIds: ids }), [updatePresence]);

  return { collaborators, remoteSelections, setMySelection };
}
