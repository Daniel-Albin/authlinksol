import { expect, heading, PASSWORD, signIn, signUp, test, uniqueEmail } from "./helpers";

test("a shopper signs up, signs out, and signs back in", async ({ page }) => {
  const email = uniqueEmail("shopper");
  await page.goto("/sign-up");
  await expect(page.getByRole("radio", { name: "Claim what I buy" })).toBeChecked();
  await signUp(page, { name: "Sam Shopper", email });
  await expect(heading(page)).toHaveText("Your products");
  await expect(page.getByText("Nothing here yet")).toBeVisible();

  await page.getByRole("button", { name: "Account" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);

  await signIn(page, email);
  await expect(page).toHaveURL(/\/owned$/);
});

test("a signed-out visitor is sent to sign in, then back where they were going", async ({ page }) => {
  const email = uniqueEmail("return");
  await signUp(page, { name: "Riley Return", email });
  await page.context().clearCookies();

  await page.goto("/owned");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fowned$/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/owned$/);
});

test("sign-up explains what's missing", async ({ page }) => {
  await page.goto("/sign-up");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Write your name.")).toBeVisible();
  await expect(page.getByText("Write an email address with an @")).toBeVisible();
  await expect(page.getByText("Use at least 10 characters.")).toBeVisible();
});

test("a wrong password says so", async ({ page }) => {
  await signIn(page, uniqueEmail("nobody"));
  await expect(page.getByText("That email and password don’t match an account.")).toBeVisible();
});
