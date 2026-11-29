import { expect, heading, test } from "./helpers";

test("the landing links brands to a brand sign-up", async ({ page }) => {
  await page.goto("/");
  await expect(heading(page)).toBeVisible();
  await page.getByRole("link", { name: "Create a brand account" }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/sign-up\?as=brand$/);
  await expect(page.getByRole("radio", { name: "Tag my products" })).toBeChecked();
  await expect(page.getByText("Tag your products and see every tap.")).toBeVisible();
});

test("the landing's Sign in opens sign-in", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Sign in", exact: true }).filter({ visible: true }).first().click();
  await expect(heading(page)).toHaveText("Sign in to AuthLink");
});

test("a demo tap is genuine, and a copied link is caught", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Try a demo tag" }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/scan\//);
  await expect(heading(page)).toHaveText("Genuine");
  await expect(page.getByText("Highlast", { exact: true }).first()).toBeVisible();

  await page.getByRole("link", { name: "Open a copied link" }).click();
  await expect(heading(page)).toHaveText("Copied link");

  await page.getByRole("link", { name: "Tap a fresh demo tag" }).click();
  await expect(heading(page)).toHaveText("Genuine");
});

test("a missing page says so and offers a way on", async ({ page }) => {
  const res = await page.goto("/no-such-page");
  expect(res?.status()).toBe(404);
  await expect(heading(page)).toHaveText("This page doesn’t exist");
  // A scan that doesn't exist streams the same page (the status is already sent by then).
  await page.goto("/scan/00000000-0000-0000-0000-000000000000");
  await expect(heading(page)).toHaveText("This page doesn’t exist");
});
