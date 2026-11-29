import { addProduct, expect, heading, png, setUpBrand, signUp, test, uniqueEmail } from "./helpers";

test("a brand sets up, adds a product with a photo and tags, and tests them", async ({ page }) => {
  const stamp = Date.now().toString(36);
  await signUp(page, { as: "brand", name: "Bea Brand", email: uniqueEmail("brand") });
  await setUpBrand(page, `E2E Goods ${stamp}`);
  await expect(page.getByText("No tags yet")).toBeVisible();

  const product = { name: "Ridge Shell Jacket", sku: "RSJ-24", description: "A waterproof three-layer shell." };
  await addProduct(page, product, 2);

  // Photo: the browser resizes it, the server stores it, and the page shows it.
  await page.getByLabel("Choose a product photo").setInputFiles({ name: "jacket.png", mimeType: "image/png", buffer: png() });
  const photo = page.getByRole("img", { name: product.name });
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);

  // Open the first tag and test a tap: it reads like a shopper's genuine result.
  await page.getByRole("table").getByRole("link").first().click();
  await expect(page).toHaveURL(/\/dashboard\/tags\//);
  const tagPage = page.url();
  await page.getByRole("button", { name: "Test a tap" }).click();
  await expect(page).toHaveURL(/\/scan\//);
  await expect(heading(page)).toHaveText("Genuine");
  await expect(page.getByText(product.name, { exact: true }).first()).toBeVisible();
  await expect(page.getByText(product.sku, { exact: true }).first()).toBeVisible();
  await expect.poll(() => page.getByRole("img", { name: product.name }).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);

  // The tap shows in the tag's history.
  await page.goto(tagPage);
  await expect(page.getByRole("table").getByText("Genuine")).toBeVisible();

  // Report it stolen: the next tap warns the shopper. Then clear it.
  await page.getByRole("button", { name: "Report stolen" }).click();
  await expect(page.getByRole("button", { name: "Clear stolen report" })).toBeVisible();
  await page.getByRole("button", { name: "Test a tap" }).click();
  await expect(heading(page)).toHaveText("Reported stolen");
  await page.goto(tagPage);
  await page.getByRole("button", { name: "Clear stolen report" }).click();
  await expect(page.getByRole("button", { name: "Report stolen" })).toBeVisible();

  // Revoke it: no more test taps, and it says so.
  await page.getByText("Revoke this tag").click();
  await page.getByRole("button", { name: "Revoke tag" }).click();
  await expect(page.getByRole("button", { name: "Test a tap" })).toBeHidden();
  await expect(page.getByText("Revoked").first()).toBeVisible();
});
