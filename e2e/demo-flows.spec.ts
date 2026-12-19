import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

const newPersonName = "Mei Lin";
const editedPersonName = "Mei Lin Ahmed";

test("capture, reload, edit, add a memory, favorite, search, filter, export, and reset", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/demo/people");
  await expect(page.getByRole("heading", { name: "Your people" })).toBeVisible();

  await expect(page.getByRole("link", { name: "Open Ali Raza" })).toBeVisible();
  await page.getByRole("link", { name: "Add person" }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { name: "Remember someone." })).toBeVisible();
  await page.getByRole("button", { name: "Add details" }).click();
  await page.getByLabel("Name or something you recognize").fill(newPersonName);
  await page.getByLabel("What they do").fill("Product designer");
  await page.getByLabel("City").fill("Lahore");
  await page.getByLabel("Where you met").fill("The paper market");
  await page.getByLabel("A detail worth keeping").fill("We compared paper prototypes.");
  await page.getByLabel("Tags, separated by commas").fill("Research, Design");
  await page.getByRole("button", { name: "Save person" }).click();
  await expect(page.getByRole("heading", { name: newPersonName })).toBeVisible();

  await page.getByRole("button", { name: `Favorite ${newPersonName}` }).click();
  await expect(page.getByRole("button", { name: `Unfavorite ${newPersonName}` })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByRole("heading", { name: newPersonName })).toBeVisible();
  await expect(page.getByRole("button", { name: `Unfavorite ${newPersonName}` })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("link", { name: "Edit" }).click();
  await page.getByLabel("Name or something you recognize").fill(editedPersonName);
  await page.getByLabel("What they do").fill("Interaction designer");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: editedPersonName })).toBeVisible();
  await expect(page.locator(".detail-heading").getByText("Interaction designer")).toBeVisible();

  await page.getByRole("button", { name: "Add memory" }).click();
  await page.getByLabel("What happened this time?").fill("We sketched a riverside reading room.");
  await page.getByLabel("Where").fill("Canal walk");
  await page.getByRole("button", { name: /^When / }).click();
  await page.getByRole("grid").locator('button[aria-current="date"]').click();
  await page.getByLabel("Who introduced you").fill("Ayesha");
  await page.getByRole("button", { name: "Save memory" }).click();
  await expect(page.locator(".encounter-timeline").getByText("We sketched a riverside reading room.")).toBeVisible();
  await page.reload();
  await expect(page.locator(".encounter-timeline").getByText("We sketched a riverside reading room.")).toBeVisible();

  await page.getByRole("button", { name: "Edit memory 2" }).click();
  await page.getByRole("textbox", { name: "Edit memory", exact: true }).fill("We compared stitched paper notebooks.");
  await page.getByRole("button", { name: "Save memory changes" }).click();
  await expect(page.locator(".encounter-timeline").getByText("We compared stitched paper notebooks.")).toBeVisible();

  await page.getByRole("button", { name: "Remove memory 2" }).click();
  await page.getByRole("button", { name: "Remove memory", exact: true }).click();
  await expect(page.locator(".encounter-timeline").getByText("We compared stitched paper notebooks.")).toHaveCount(0);
  await expect(page.locator(".encounter-timeline").getByText("We sketched a riverside reading room.")).toBeVisible();

  await page.getByRole("link", { name: "Your people" }).click();
  const search = page.getByRole("searchbox", { name: "Who do you remember?" });
  await search.fill("riverside reading room");
  await expect(page.getByRole("status").filter({ hasText: "1 person found" })).toBeVisible();
  await expect(page.getByRole("link", { name: `Open ${editedPersonName}` })).toBeVisible();

  await page.getByRole("button", { name: "Clear search" }).click();
  const filters = page.getByRole("button", { name: /Filters & sort/ });
  await expect(filters).toHaveAttribute("aria-expanded", "false");
  await filters.click();
  await page.getByRole("button", { name: /City/i }).click();
  await page.getByRole("option", { name: "Lahore" }).click();
  await page.getByRole("button", { name: /Tag/i }).click();
  await page.getByRole("option", { name: "Research" }).click();
  await expect(page.getByRole("link", { name: `Open ${editedPersonName}` })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "1 person" })).toBeVisible();
  await page.getByRole("tab", { name: "Favorites" }).click();
  await expect(page.getByRole("link", { name: `Open ${editedPersonName}` })).toBeVisible();

  await page.getByRole("button", { name: /City/i }).click();
  await page.getByRole("option", { name: "All cities" }).click();
  await page.getByRole("button", { name: /Tag/i }).click();
  await page.getByRole("option", { name: "All tags" }).click();
  await page.getByRole("tab", { name: "All people" }).click();
  await page.getByRole("searchbox", { name: "Who do you remember?" }).fill("Ali Raza");
  await page.getByRole("link", { name: "Open Ali Raza" }).click();
  await expect(page.getByRole("heading", { name: "Ali Raza" })).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download contact" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.vcf$/i);
  const vcardPath = await download.path();
  expect(vcardPath).not.toBeNull();
  const vcard = await readFile(vcardPath!, "utf8");
  expect(vcard).toContain("BEGIN:VCARD");
  expect(vcard).toContain("FN:Ali Raza");
  expect(vcard).toContain("END:VCARD");

  await page.getByRole("link", { name: "Your people" }).click();
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(page.getByRole("alertdialog", { name: "Reset this demo?" })).toBeVisible();
  await page.getByRole("button", { name: "Reset demo" }).click();
  await expect(page.getByRole("heading", { name: "Your people" })).toBeVisible();
  await expect(page.getByText("Demo reset. The original people are back.")).toBeAttached();
  await page.getByRole("searchbox", { name: "Who do you remember?" }).fill("Mei Lin Ahmed");
  await expect(page.getByRole("heading", { name: "No one matches this memory yet." })).toBeVisible();
});
