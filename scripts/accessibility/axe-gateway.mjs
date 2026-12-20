import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const templatePath = resolve("core/corehttp/gateway/assets/src/directory-index.html");
const cssPath = resolve("core/corehttp/gateway/assets/src/style.css");
const template = await readFile(templatePath, "utf8");
const css = await readFile(cssPath, "utf8");

function renderFixture(source) {
  return source.replace(/\\{\\{([\\s\\S]*?)\\}\\}/g, (_match, rawExpression) => {
    const expression = rawExpression.trim().replace(/^-|-$/g, "").trim();
    if (/^(?:\\$root\\s*:=|if\\b|else\\b|end\\b|range\\b|with\\b)/.test(expression)) return "";
    if (expression.includes(".BackLink")) return "../";
    if (expression.includes(".GatewayURL")) return "https://gateway.btfs.io";
    if (expression.includes(".ShortHash")) return "bafy-short-id";
    if (expression.includes(".Hash")) return "bafy-example-content-id";
    if (expression.includes(".Size")) return "1 KB";
    if (expression.includes(".Name")) return "example.txt";
    if (expression.includes(".Path")) return "example-directory";
    return "";
  });
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const report = {
  standard: "WCAG 2.2 AA",
  note: "The Go template is rendered with representative fixture values; this is an automated template-level check, not a live gateway scan.",
  violations: [],
  incomplete: [],
};

try {
  await page.setContent(renderFixture(template), { waitUntil: "load" });
  await page.addStyleTag({ content: css });
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  report.violations = results.violations;
  report.incomplete = results.incomplete;
  await writeFile("axe-results.json", JSON.stringify(report, null, 2));
  console.log(`axe-core: ${results.violations.length} violation(s), ${results.incomplete.length} item(s) require manual review.`);
  if (results.violations.length) {
    for (const violation of results.violations) {
      console.error(`- ${violation.id}: ${violation.help}`);
      for (const node of violation.nodes) console.error(`  ${node.target.join(", ")}`);
    }
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
