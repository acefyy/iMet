import { expect, test } from "@playwright/test";

for (const width of [390, 1280]) {
  test(`badge content and live editor preview at ${width}px`, async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: width === 390 ? "reduce" : "no-preference", colorScheme: width === 390 ? "dark" : "light" });
    await page.goto("/demo/people/ali-raza");
    const badge = page.getByRole("region", { name: "Ali Raza's badge" });
    const note = page.getByRole("region", { name: "What stayed with you" }).locator("p");
    await expect(note).toContainText("sketches");
    await badge.getByRole("button", { name: /Turn/ }).press("Enter");
    await expect(badge).toContainText("NIC Lahore");
    await expect(badge).not.toContainText(await note.innerText());
    await page.goto("/demo/people/new");
    await page.getByRole("button", { name: "Add details" }).click();
    await page.getByLabel("Name or something you recognize").fill("Preview only");
    await page.getByLabel("Where you met").fill("Book fair");
    const preview = page.getByRole("complementary", { name: "Badge preview" });
    await expect(preview).toBeVisible();
    await preview.scrollIntoViewIfNeeded();
    if (width === 1280) await expect(preview.locator("canvas")).toBeVisible({ timeout: 15000 });
    await preview.getByRole("button", { name: "Turn Preview only's badge" }).press("Enter");
    await expect(preview).toContainText("Book fair");
    await page.getByLabel("Where you met").fill("Library");
    await expect(preview).toContainText("Library");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
}
