import { Suspense } from "react";
import View from "./view";

// The token comes from the URL, which is only known per request, so the
// client view streams in behind a plain paper background.
export default function Page() {
  return (
    <Suspense fallback={<main className="graph-paper min-h-dvh" aria-busy="true" />}>
      <View />
    </Suspense>
  );
}
