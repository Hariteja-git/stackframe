import View from "./view";

// Reads the session per request (see ../layout.tsx), so navigation here may block.
export const instant = false;

export default function Page() {
  return <View />;
}
