import { Composio } from "@composio/core";
import { writeFileSync } from "fs";

const composio = new Composio({ apiKey: "ak_JEjAUKLHYr8ZbdgpaSpA" });

console.log("Fetching Google Super tools...");
const gsTools = await composio.tools.getRawComposioTools({
  toolkits: ["googlesuper"],
  limit: 1000,
});
console.log(`Got ${gsTools.length} Google Super tools`);
writeFileSync("googlesuper_tools.json", JSON.stringify(gsTools, null, 2));

console.log("Fetching GitHub tools...");
const ghTools = await composio.tools.getRawComposioTools({
  toolkits: ["github"],
  limit: 1000,
});
console.log(`Got ${ghTools.length} GitHub tools`);
writeFileSync("github_tools.json", JSON.stringify(ghTools, null, 2));

console.log("Done!");
