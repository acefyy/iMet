import { expect, test } from "@playwright/test";

test("login stays available when Google and outgoing email are unavailable", async ({ page }) => {
  await page.route("**/api/account/providers", (route) => route.fulfill({ json: { google: false, email: false } }));
  await page.goto("/login?verified=1");
  await expect(page.getByText("Email verified. You can log in now.")).toBeVisible();
  await expect(page.getByText("Checking account options…")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toHaveCount(0);
  await page.goto("/signup");
  await expect(page.getByText(/Email signup is unavailable/)).toBeVisible();
  await page.goto("/recover?error=INVALID_TOKEN");
  await expect(page.getByText(/This reset link is invalid or expired/)).toBeVisible();
});

for (const width of [390, 1280]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test.describe(`${width}px, ${colorScheme}`, () => {
      test.use({ viewport: { width, height: 844 }, colorScheme });
      test("account forms offer only the configured methods and fit the viewport", async ({ page }) => {
        await page.route("**/api/account/providers", (route) => route.fulfill({ json: { google: true, email: true } }));
        for (const path of ["/login", "/signup", "/recover"]) {
          await page.goto(path);
          const main = page.getByRole("main");
          await expect(main.locator('input[type="email"]')).toBeVisible();
          await expect(main.locator('input[name="username"]')).toHaveCount(0);
          const signIn = path !== "/recover";
          await expect(main.getByRole("button", { name: "Continue with Google" })).toHaveCount(signIn ? 1 : 0);
          await expect(main.locator('input[type="password"]')).toHaveCount(signIn ? 1 : 0);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          expect(overflow, path).toBeLessThanOrEqual(0);
        }
      });
    });
  }
}
