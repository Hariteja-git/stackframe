"use client";

import { nodeTitle, type NodeKind } from "@stackframe/shared";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { NODE_META, NODE_ORDER } from "./node-meta";
import type { AppNode } from "./types";

/** Text a node can be found by: its title plus the descriptive fields. */
export function searchableText(node: AppNode): string {
  const parts: string[] = [nodeTitle(node.type as NodeKind, node.data)];
  for (const value of Object.values(node.data)) {
    if (typeof value === "string") parts.push(value);
    else if (Array.isArray(value)) parts.push(value.filter((v) => typeof v === "string").join(" "));
  }
  return parts.join(" ").toLowerCase();
}

export function SearchDialog({
  open,
  onOpenChange,
  nodes,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nodes: AppNode[];
  onPick: (node: AppNode) => void;
}) {
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Find on board" description="Search nodes by name, technology or content">
      <Command>
      <CommandInput placeholder="Find a service, table, endpoint…" />
      <CommandList>
        <CommandEmpty>Nothing on this board matches.</CommandEmpty>
        {NODE_ORDER.map((kind) => {
          const ofKind = nodes.filter((n) => n.type === kind);
          if (!ofKind.length) return null;
          const meta = NODE_META[kind];
          const Icon = meta.icon;
          return (
            <CommandGroup key={kind} heading={meta.label}>
              {ofKind.map((node) => (
                <CommandItem
                  key={node.id}
                  value={`${node.id} ${searchableText(node)}`}
                  onSelect={() => {
                    onPick(node);
                    onOpenChange(false);
                  }}
                >
                  <Icon className="size-4 text-graphite" strokeWidth={1.75} />
                  <span className="truncate">{nodeTitle(kind, node.data)}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          );
        })}
      </CommandList>
      </Command>
    </CommandDialog>
  );
}
