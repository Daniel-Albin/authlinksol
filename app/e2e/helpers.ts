import { execFileSync } from "node:child_process";
import { deflateSync } from "node:zlib";
import { test as base, expect, type Page } from "@playwright/test";

/**
 * Fails any test whose page throws, logs an error, or gets a server error (a photo that 500s
 * still takes up its space on the page), so broken pages can't pass quietly. An expected 4xx,
 * like a wrong password's 401, is fine.
 */
export const test = base.extend<{ pageErrors: string[] }>({
  pageErrors: [
    async ({ context }, use) => {
      const errors: string[] = [];
      context.on("page", (p) => watch(p, errors));
      for (const p of context.pages()) watch(p, errors);
      await use(errors);
      expect(errors, "errors in the browser console").toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

function watch(page: Page, errors: string[]) {
  page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) errors.push(`${page.url()}: ${m.text()}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 500) errors.push(`${r.status()} ${r.request().method()} ${r.url()}`);
  });
}

let n = 0;
export const uniqueEmail = (who: string) => `e2e-${who}-${Date.now().toString(36)}${n++}@example.com`;
export const PASSWORD = "correct horse battery";

export async function signUp(page: Page, opts: { as?: "owner" | "brand"; name: string; email: string }) {
  await page.goto(opts.as === "brand" ? "/sign-up?as=brand" : "/sign-up");
  await fillAccount(page, opts.name, opts.email);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(opts.as === "brand" ? /\/dashboard$/ : /\/owned$/);
}

export async function fillAccount(page: Page, name: string, email: string) {
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
}

export async function signIn(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Sets up a brand for a freshly signed-up brand account, leaving the browser on the overview. */
export async function setUpBrand(page: Page, name: string) {
  await expect(page.getByRole("heading", { name: "Set up your brand" })).toBeVisible();
  await page.getByLabel("Brand name").fill(name);
  await page.getByRole("button", { name: "Set up brand" }).click();
  await expect(page.getByRole("heading", { name: "Set up your brand" })).toBeHidden();
}

/** Adds a product with `count` tags, leaving the browser on the product's page. */
export async function addProduct(page: Page, product: { name: string; sku: string; description: string }, count: number) {
  await page.goto("/dashboard/products/new");
  await page.getByLabel("Product name").fill(product.name);
  await page.getByLabel("Product code (SKU)").fill(product.sku);
  await page.getByLabel("Description").fill(product.description);
  await page.getByRole("button", { name: "Add product" }).click();
  await expect(page.getByRole("heading", { level: 1, name: product.name })).toBeVisible();
  await page.getByLabel("How many").fill(String(count));
  await page.getByRole("button", { name: "Add tags" }).click();
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(count + 1);
}

/** The URL a phone would open from the tag right now (tags are simulated). */
export function tapUrl(tagId: string): string {
  return execFileSync("npm", ["run", "-s", "tap", "--", tagId], { encoding: "utf8" }).trim();
}

export const heading = (page: Page) => page.getByRole("heading", { level: 1 });

/** A small solid-colour PNG, built here so the tests carry no image files. */
export function png(width = 160, height = 120, rgb: [number, number, number] = [90, 185, 252]): Buffer {
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) row.set(rgb, 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

function crc32(buf: Buffer): number {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
