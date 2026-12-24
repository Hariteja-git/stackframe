export interface Mention {
  id: string;
  name: string;
}

/** Converts the human-readable "@Name" text back into mention tokens on submit. */
export function encodeMentions(text: string, mentions: Mention[]): string {
  let out = text;
  for (const m of [...mentions].sort((a, b) => b.name.length - a.name.length)) {
    out = out.split(`@${m.name}`).join(`@[${m.name}](${m.id})`);
  }
  return out;
}
