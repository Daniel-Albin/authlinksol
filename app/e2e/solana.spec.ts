import { addProduct, expect, fillAccount, heading, setUpBrand, signUp, tapUrl, test, uniqueEmail } from "./helpers";

// Writes to Solana devnet (AuthLink's admin key pays the fees), so it runs only when asked:
//   E2E_CHAIN=1 npm run e2e -w @authlink/app
test.skip(!process.env.E2E_CHAIN, "set E2E_CHAIN=1 to publish, claim and transfer on devnet");
test.setTimeout(300_000);

test("a brand publishes on Solana, a shopper claims, reports stolen and transfers", async ({ browser }) => {
  const stamp = Date.now().toString(36);
  const brand = await (await browser.newContext()).newPage();
  const shopper = await (await browser.newContext()).newPage();
  const friend = await (await browser.newContext()).newPage();
  const friendEmail = uniqueEmail("friend");
  await signUp(friend, { name: "Frankie Friend", email: friendEmail });

  // The brand publishes itself, then its tag.
  await signUp(brand, { as: "brand", name: "Bea Brand", email: uniqueEmail("chainbrand") });
  await setUpBrand(brand, `E2E Chain ${stamp}`);
  await brand.getByRole("button", { name: "Publish on Solana" }).click();
  // The button reads "Publishing on Solana…" while it works; the whole notice goes once it's done.
  await expect(brand.getByText("Publish your brand to give each product")).toBeHidden({ timeout: 90_000 });

  const product = { name: "Canyon Daypack", sku: "CDP-20", description: "A 20-litre pack with a padded laptop sleeve." };
  await addProduct(brand, product, 1);
  await brand.getByRole("button", { name: "Publish 1 tag on Solana" }).click();
  await expect(brand.getByText("Its tag is on Solana.")).toBeVisible({ timeout: 90_000 });
  await brand.getByRole("table").getByRole("link").first().click();
  await expect(brand).toHaveURL(/\/dashboard\/tags\/[0-9a-f-]{36}$/);
  const tagId = brand.url().split("/").pop()!;

  // A shopper taps the tag, makes an account from the result, and claims it.
  await shopper.goto(tapUrl(tagId));
  await expect(heading(shopper)).toHaveText("Genuine");
  await expect(shopper.getByText("No owner yet")).toBeVisible();
  await shopper.getByRole("link", { name: "Sign in to claim" }).click();
  await expect(heading(shopper)).toHaveText("Sign in to claim your product");
  await shopper.getByRole("link", { name: "Create an account" }).click();
  await expect(heading(shopper)).toHaveText("Create an account to claim it");
  await expect(shopper.getByRole("radio")).toHaveCount(0);
  await fillAccount(shopper, "Sam Shopper", uniqueEmail("claimer"));
  await shopper.getByRole("button", { name: "Create account" }).click();
  await expect(shopper).toHaveURL(/\/scan\//);
  await shopper.getByRole("button", { name: "Claim this product" }).click();
  // exact: "You" would also match the header's "Your products".
  await expect(shopper.getByRole("link", { name: "You", exact: true })).toBeVisible({ timeout: 90_000 });

  // It's on their products page, with the record on Solana.
  await shopper.goto("/owned");
  await shopper.getByRole("link", { name: new RegExp(product.name) }).click();
  await expect(heading(shopper)).toHaveText(product.name);
  await expect(shopper.getByText("Changed hands")).toBeVisible();

  // Report it stolen, then get it back.
  await shopper.getByRole("button", { name: "Report stolen", exact: true }).click();
  await expect(shopper.getByRole("button", { name: "It’s back with me" })).toBeVisible({ timeout: 90_000 });
  await shopper.getByRole("button", { name: "It’s back with me" }).click();
  await expect(shopper.getByRole("button", { name: "Report stolen", exact: true })).toBeVisible({ timeout: 90_000 });

  // Transfer it to a friend: it leaves the shopper's products and shows up in the friend's.
  await shopper.getByLabel("New owner’s email").fill(friendEmail);
  await shopper.getByRole("button", { name: "Transfer", exact: true }).click();
  await expect(shopper).toHaveURL(/\/owned$/, { timeout: 90_000 });
  await expect(shopper.getByText("Nothing here yet")).toBeVisible();
  await friend.goto("/owned");
  await expect(friend.getByRole("link", { name: new RegExp(product.name) })).toBeVisible();
  await friend.getByRole("link", { name: new RegExp(product.name) }).click();
  await expect(friend.getByText("1 time")).toBeVisible();
});
