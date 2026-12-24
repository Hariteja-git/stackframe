// Vercel Function: every request is rewritten here (see vercel.json) and handled by
// the compiled Nest app in dist/, built by scripts/vercel-build.mjs.
export { default } from "../dist/serverless.js";
