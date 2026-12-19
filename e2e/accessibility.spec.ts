import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const viewports = [
  { name: "phone", viewport: { width: 390, height: 844 } },
  { name: "desktop", viewport: { width: 1440, height: 900 } },
] as const;
const themes = ["light", "dark"] as const;

for (const theme of themes) {
  for (const device of viewports) {
    test.describe(`${theme} appearance, ${device.name}`, () => {
      test.use({ viewport: device.viewport, colorScheme: theme, reducedMotion: "reduce", hasTouch: device.name === "phone" });

      test("collection, capture form, and person detail have no axe violations", async ({ page }) => {
        await page.addInitScript((appearance) => {
          window.localStorage.setItem("imet:appearance:v1", appearance);
        }, theme);

        await page.goto("/demo/people");
        await expect(page.getByRole("heading", { name: "Your people" })).toBeVisible();
        await expect(page.locator("html")).toHaveClass(new RegExp(`\\b${theme}\\b`));
        await expect(page.getByRole("link", { name: "Open Ali Raza" })).toBeVisible();
        await expectNoAxeViolations(page, `${theme} collection at ${device.name}`);

        await page.getByRole("link", { name: "Add person" }).click();
        await expect(page.getByRole("heading", { name: "Remember someone." })).toBeVisible();
        await expectNoAxeViolations(page, `${theme} capture form at ${device.name}`);

        await page.goto("/demo/people");
        await page.getByRole("link", { name: "Open Ali Raza" }).click();
        await expect(page.getByRole("heading", { name: "Ali Raza" })).toBeVisible();
        await expectNoAxeViolations(page, `${theme} person details at ${device.name}`);
      });
    });
  }
}

async function expectNoAxeViolations(page: Page, context: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), context).toBeLessThanOrEqual(1);
  const results = await new AxeBuilder({ page }).analyze();
  const failures = results.violations.map(({ id, nodes }) => ({ id, count: nodes.length, target: nodes[0].target, reason: nodes[0].failureSummary }));
  expect(failures, context).toEqual([]);
}
