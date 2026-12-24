const KEY = "stackframe:lastWorkspace";

/** Remembers the last opened workspace on this device (a convenience, never used for access). */
export const lastWorkspace = {
  get: (): string | null => {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  },
  set: (id: string) => {
    try {
      localStorage.setItem(KEY, id);
    } catch {
      /* storage unavailable (private mode) — nothing to remember */
    }
  },
};
