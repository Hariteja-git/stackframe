"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { keys, useApi } from "./queries";

/** Matches the API's presence window: two missed beats and a member shows as offline. */
const HEARTBEAT_MS = 45_000;

/**
 * Tells the API this person has the app open, so teammates see them as online.
 * Beats while the tab is visible; a hidden or closed tab simply stops, and the
 * API lets presence lapse. Signing out ends it at once (see useGoOffline).
 */
export function PresenceHeartbeat() {
  const api = useApi();
  const queryClient = useQueryClient();

  useEffect(() => {
    let first = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    const beat = () => {
      api<void>("/me/presence", { method: "POST" })
        .then(() => {
          // The first beat changes this person's own status: refresh what shows it.
          if (first) {
            first = false;
            void queryClient.invalidateQueries({ queryKey: keys.me });
            void queryClient.invalidateQueries({ queryKey: ["members"] });
          }
        })
        .catch(() => {
          // A missed beat only delays presence; the next one retries.
        });
    };
    const start = () => {
      if (timer || document.visibilityState !== "visible") return;
      beat();
      timer = setInterval(beat, HEARTBEAT_MS);
    };
    const stop = () => {
      clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => (document.visibilityState === "visible" ? start() : stop());
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [api, queryClient]);

  return null;
}

/** Ends presence before signing out, so teammates stop seeing this person as online. */
export function useGoOffline() {
  const api = useApi();
  return () => api<void>("/me/presence", { method: "DELETE" }).catch(() => undefined);
}
