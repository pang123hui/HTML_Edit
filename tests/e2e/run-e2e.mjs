import { launchBrowser } from './helpers.mjs';
import { ADVANCED_SCENARIOS } from './scenarios-advanced.mjs';
import { CORE_SCENARIOS } from './scenarios-core.mjs';

const ALL_SCENARIOS = [...CORE_SCENARIOS, ...ADVANCED_SCENARIOS];

async function main() {
  const browser = await launchBrowser();
  try {
    for (const [name, fn] of ALL_SCENARIOS) {
      await fn(browser);
      console.log(`PASS ${name}`);
    }
    console.log(`E2E ALL PASSED (${ALL_SCENARIOS.length} scenarios)`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exit(1);
});
