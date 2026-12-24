"use client";

import { getNodesBounds, getViewportForBounds, type Node } from "@xyflow/react";
import { toPng, toSvg } from "html-to-image";
import { normalizeDocument, toMermaid } from "@stackframe/shared";
import type { AppEdge, AppNode } from "./types";

const PADDING = 48;
const MAX_DIMENSION = 4096;

export function fileSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "board";
}

function download(href: string, filename: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function downloadText(text: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  download(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/**
 * Renders the whole diagram (not just the visible part) by cloning the React
 * Flow viewport with a transform that fits every node, as React Flow's own
 * export example does.
 */
async function renderImage(nodes: Node[], kind: "png" | "svg"): Promise<string> {
  const viewport = document.querySelector<HTMLElement>(".react-flow__viewport");
  if (!viewport) throw new Error("The canvas isn't ready yet.");
  if (!nodes.length) throw new Error("Add something to the board before exporting an image.");
  const bounds = getNodesBounds(nodes);
  const width = Math.min(MAX_DIMENSION, Math.ceil(bounds.width + PADDING * 2));
  const height = Math.min(MAX_DIMENSION, Math.ceil(bounds.height + PADDING * 2));
  const { x, y, zoom } = getViewportForBounds(bounds, width, height, 0.2, 2, PADDING / Math.max(width, height));
  const options = {
    backgroundColor: "#f5f6f8",
    width,
    height,
    pixelRatio: kind === "png" ? 2 : 1,
    style: {
      width: `${width}px`,
      height: `${height}px`,
      transform: `translate(${x}px, ${y}px) scale(${zoom})`,
    },
    // Interaction-only chrome stays out of exports.
    filter: (el: HTMLElement) =>
      !(el.classList?.contains("react-flow__handle") || el.classList?.contains("react-flow__resize-control")),
  };
  return kind === "png" ? toPng(viewport, options) : toSvg(viewport, options);
}

export async function exportPng(nodes: Node[], name: string) {
  download(await renderImage(nodes, "png"), `${fileSlug(name)}.png`);
}

export async function exportSvg(nodes: Node[], name: string) {
  download(await renderImage(nodes, "svg"), `${fileSlug(name)}.svg`);
}

export function exportMermaid(nodes: AppNode[], edges: AppEdge[], name: string): { source: string; skippedNodes: number } {
  const result = toMermaid(normalizeDocument({ nodes, edges }));
  downloadText(result.source, `${fileSlug(name)}.mmd`, "text/plain;charset=utf-8");
  return result;
}

export function mermaidSource(nodes: AppNode[], edges: AppEdge[]) {
  return toMermaid(normalizeDocument({ nodes, edges }));
}

export function exportJson(nodes: AppNode[], edges: AppEdge[], name: string) {
  const doc = normalizeDocument({ nodes, edges });
  downloadText(JSON.stringify(doc, null, 2), `${fileSlug(name)}.stackframe.json`, "application/json");
}
