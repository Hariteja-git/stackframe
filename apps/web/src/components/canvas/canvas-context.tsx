"use client";

import { createContext, useContext } from "react";

export interface RemoteSelection {
  name: string;
  color: string;
}

export interface CanvasContextValue {
  readOnly: boolean;
  /** Open (unresolved) comment threads per node id. */
  commentCounts: Record<string, number>;
  /** Other collaborators' selections, per node id. */
  remoteSelections: Record<string, RemoteSelection[]>;
  /** Node ids matching the current search, highlighted on the canvas. */
  highlighted: Set<string>;
  openComments?: (nodeId: string) => void;
}

const empty: CanvasContextValue = {
  readOnly: true,
  commentCounts: {},
  remoteSelections: {},
  highlighted: new Set(),
};

export const CanvasContext = createContext<CanvasContextValue>(empty);

export const useCanvasContext = () => useContext(CanvasContext);
