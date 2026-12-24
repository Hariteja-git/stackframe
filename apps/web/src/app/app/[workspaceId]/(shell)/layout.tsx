import type { ReactNode } from "react";
import ShellView from "./shell-view";

export const instant = false;

export default function ShellLayout({ children }: { children: ReactNode }) {
  return <ShellView>{children}</ShellView>;
}
