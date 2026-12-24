"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { NODE_META, NODE_ORDER } from "./node-meta";

const GROUPS: { title: string; items: [string, string[]][] }[] = [
  {
    title: "Canvas",
    items: [
      ["Select tool", ["V"]],
      ["Pan tool (or hold Space)", ["H"]],
      ["Find on board", ["Ctrl", "K"]],
      ["Fit to view", ["Shift", "1"]],
      ["Zoom in / out", ["+", "−"]],
      ["Toggle minimap", ["M"]],
      ["Keyboard shortcuts", ["?"]],
    ],
  },
  {
    title: "Editing",
    items: [
      ["Undo", ["Ctrl", "Z"]],
      ["Redo", ["Ctrl", "Shift", "Z"]],
      ["Duplicate", ["Ctrl", "D"]],
      ["Copy / paste", ["Ctrl", "C / V"]],
      ["Select all", ["Ctrl", "A"]],
      ["Delete selection", ["Del"]],
      ["Nudge selection", ["Arrow keys"]],
      ["Multi-select", ["Shift", "click"]],
      ["Deselect / close", ["Esc"]],
    ],
  },
];

export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>On macOS, use ⌘ instead of Ctrl.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-x-8 gap-y-6 sm:grid-cols-3">
          {GROUPS.map((group) => (
            <section key={group.title}>
              <h3 className="mb-2 font-sans text-[12px] font-semibold text-graphite">{group.title}</h3>
              <dl className="space-y-1.5">
                {group.items.map(([label, combo]) => (
                  <div key={label} className="flex items-center justify-between gap-3 text-[13px]">
                    <dt className="text-ink">{label}</dt>
                    <dd className="flex shrink-0 gap-1">
                      {combo.map((k) => (
                        <Kbd key={k}>{k}</Kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          <section>
            <h3 className="mb-2 font-sans text-[12px] font-semibold text-graphite">Add at pointer</h3>
            <dl className="space-y-1.5">
              {NODE_ORDER.map((kind) => (
                <div key={kind} className="flex items-center justify-between gap-3 text-[13px]">
                  <dt className="text-ink">{NODE_META[kind].label}</dt>
                  <dd>
                    <Kbd>{NODE_META[kind].shortcut}</Kbd>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
