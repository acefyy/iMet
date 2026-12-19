import { expect, test } from "@playwright/test";
import sharp from "sharp";

test("the hero badge draws beyond its column and stays attached on scroll", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/");
  const figure = page.getByRole("figure");
  const badge = figure.getByRole("region", { name: /badge/ });
  await expect(figure.locator("canvas")).toBeVisible({ timeout: 15000 });
  await expect(figure.getByText("Drag to swing.")).toBeVisible();
  const stage = await badge.boundingBox();
  if (!stage) throw new Error("Missing badge stage");
  const x = stage.x + stage.width / 2;
  const y = stage.y + stage.height * 0.58;
  const target = { x: Math.floor(stage.x - 135), y: Math.floor(stage.y + stage.height + 90) };
  const clip = { x: target.x - 70, y: target.y - 70, width: 140, height: 140 };

  // A larger canvas alone doesn't prove the badge is painted outside the stage.
  async function yellowPixels() {
    const pixels = await sharp(await page.screenshot({ clip })).removeAlpha().raw().toBuffer();
    let count = 0;
    for (let i = 0; i < pixels.length; i += 3) {
      const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
      if (r > 115 && g > 90 && b < g * 0.7 && r > b * 1.4) count++;
    }
    return count;
  }

  const resting = await yellowPixels();
  await page.mouse.move(x, y);
  await page.mouse.down();
  try {
    await page.mouse.move(target.x, target.y, { steps: 6 });
    await expect.poll(yellowPixels, { timeout: 7000 }).toBeGreaterThan(resting + 1000);
  } finally {
    await page.mouse.up();
  }
  await page.evaluate(() => window.scrollBy(0, 130));
  await expect.poll(async () => (await figure.locator("canvas").boundingBox())?.y).toBeCloseTo(0, 0);
  await expect.poll(async () => (await badge.boundingBox())?.y).toBeCloseTo(stage.y - 130, 0);
});

for (const width of [390, 1280]) {
  test(`appearance, action colors and clue placement at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    const figure = page.getByRole("figure");
    const clue = figure.getByRole("link", { name: /Shopify designer/ });
    const appearance = page.getByRole("button", { name: /Appearance/ });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await appearance.scrollIntoViewIfNeeded();
    const scroll = await page.evaluate(() => window.scrollY);
    for (const mode of ["dark", "light", "system"]) {
      await appearance.click();
      const option = page.getByRole("option", { name: new RegExp(`^${mode}$`, "i") });
      await expect(option).toBeInViewport();
      await option.click();
      await expect(page.getByRole("listbox")).toBeHidden();
      await expect(appearance).toHaveText(new RegExp(mode, "i"));
      if (mode !== "system") await expect(page.locator("html")).toHaveClass(new RegExp(`\\b${mode}\\b`));
      expect(await page.evaluate(() => window.scrollY)).toBeCloseTo(scroll, 0);
      const hero = page.getByRole("region", { name: "Keep more than a name." });
      const colors = await hero.getByRole("link").evaluateAll(links => links.map(link => getComputedStyle(link).backgroundColor));
      expect(colors[0]).not.toEqual(colors[1]);
      const card = await figure.boundingBox();
      const note = await clue.boundingBox();
      if (!card || !note) throw new Error("Hero artwork is missing");
      expect(note.x + note.width / 2).toBeCloseTo(card.x + card.width / 2, 0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
  });
}
