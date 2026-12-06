import { defineConfig } from "astro/config";

// Static site: `npm run build` writes plain files into dist/.
// Any host that can serve files can publish it.
export default defineConfig({
  output: "static",
});
