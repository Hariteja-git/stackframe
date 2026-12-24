"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, type ComponentProps, type Ref } from "react";
import { cn } from "@/lib/utils";
import { Textarea } from "./textarea";

/**
 * A textarea that grows to fit its text: no drag handle and no inner scrollbar.
 * `rows` sets the starting (minimum) height. Sized in script rather than with
 * CSS `field-sizing`, which not every browser supports yet.
 */
export function AutoTextarea({ className, ref, value, ...props }: ComponentProps<"textarea"> & { ref?: Ref<HTMLTextAreaElement> }) {
  const inner = useRef<HTMLTextAreaElement | null>(null);

  const setRefs = useCallback(
    (el: HTMLTextAreaElement | null) => {
      inner.current = el;
      if (typeof ref === "function") ref(el);
      else if (ref) ref.current = el;
    },
    [ref],
  );

  const fit = useCallback(() => {
    const el = inner.current;
    if (!el) return;
    el.style.height = "auto"; // collapse to `rows` so the field can also shrink
    const borders = el.offsetHeight - el.clientHeight;
    el.style.height = `${el.scrollHeight + borders}px`;
  }, []);

  // Refit whenever the text changes, before paint, so the box never flickers.
  useLayoutEffect(fit, [value, fit]);

  // Text rewraps when the panel's width changes (window resize, panel open).
  useEffect(() => {
    const el = inner.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return; // ignore the height changes fit() itself makes
      width = el.clientWidth;
      fit();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [fit]);

  return (
    <Textarea
      ref={setRefs}
      value={value}
      className={cn("field-sizing-fixed resize-none overflow-hidden", className)}
      {...props}
    />
  );
}
