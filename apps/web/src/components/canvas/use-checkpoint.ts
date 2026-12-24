"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { normalizeDocument, type BoardDocument } from "@stackframe/shared";
import { useSaveDocument } from "@/lib/queries";
import type { AppEdge, AppNode } from "./types";

export type SaveState = "saved" | "pending" | "saving" | "error";

const DEBOUNCE_MS = 1200;

/**
 * Persists the canvas to PostgreSQL (the durable checkpoint) a moment after it
 * stops changing. In realtime mode Liveblocks is the live copy and this keeps
 * the checkpoint fresh for exports, share links and new rooms; in single-user
 * mode this is the only persistence.
 */
export function useCheckpoint(boardId: string, nodes: AppNode[], edges: AppEdge[], enabled: boolean, initial: BoardDocument) {
  const save = useSaveDocument(boardId);
  const [state, setState] = useState<SaveState>("saved");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const lastSaved = useRef(JSON.stringify(normalizeDocument(initial)));
  const inFlight = useRef<Promise<unknown> | null>(null);
  /** Bumped to retry a failed save; consecutive failures drive the backoff. */
  const [attempt, setAttempt] = useState(0);
  const failures = useRef(0);

  const serialized = (() => {
    try {
      return JSON.stringify(normalizeDocument({ nodes, edges }));
    } catch {
      return null; // Mid-edit invalid state (e.g. a field over its limit); wait for the next change.
    }
  })();

  useEffect(() => {
    if (!enabled || serialized === null || serialized === lastSaved.current) return;
    setState("pending");
    const timer = setTimeout(async () => {
      if (inFlight.current) await inFlight.current.catch(() => undefined);
      setState("saving");
      const doc = JSON.parse(serialized) as BoardDocument;
      const request = save(doc);
      inFlight.current = request;
      try {
        await request;
        lastSaved.current = serialized;
        failures.current = 0;
        setLastSavedAt(new Date());
        setState("saved");
      } catch {
        failures.current += 1;
        setState("error");
      } finally {
        inFlight.current = null;
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [serialized, enabled, save, attempt]);

  // After a failed save, retry with backoff, and immediately when the browser comes back online.
  useEffect(() => {
    if (state !== "error") return;
    const retry = () => setAttempt((a) => a + 1);
    const delay = Math.min(30_000, 2_000 * 2 ** Math.max(0, failures.current - 1));
    const timer = setTimeout(retry, delay);
    window.addEventListener("online", retry);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", retry);
    };
  }, [state]);

  // Warn before leaving with unsaved single-user changes.
  useEffect(() => {
    if (state === "saved") return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [state]);

  // Latest values for flush(), which runs outside React's render cycle.
  const latest = useRef({ serialized, enabled });
  useEffect(() => {
    latest.current = { serialized, enabled };
  }, [serialized, enabled]);

  /**
   * Saves any pending changes right now instead of waiting for the debounce.
   * Used before leaving the board, since navigating away cancels the timer.
   * Rejects if the save fails, so the caller can keep the person on the board.
   */
  const flush = useCallback(async () => {
    if (inFlight.current) await inFlight.current.catch(() => undefined);
    const { serialized: pending, enabled: on } = latest.current;
    if (!on || pending === null || pending === lastSaved.current) return;
    setState("saving");
    const request = save(JSON.parse(pending) as BoardDocument);
    inFlight.current = request;
    try {
      await request;
      lastSaved.current = pending;
      failures.current = 0;
      setLastSavedAt(new Date());
      setState("saved");
    } catch (error) {
      failures.current += 1;
      setState("error");
      throw error;
    } finally {
      inFlight.current = null;
    }
  }, [save]);

  return {
    state,
    lastSavedAt,
    flush,
    markSaved: (doc: BoardDocument) => (lastSaved.current = JSON.stringify(normalizeDocument(doc))),
  };
}
