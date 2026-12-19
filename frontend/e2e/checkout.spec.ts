import { expect, test } from "@playwright/test";

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

test("a new customer can order a product and cancel it before paying", async ({ page, request }) => {
  // Whatever the catalogue holds, pick something that can be bought.
  const listing = await request.get(`${API}/products?in_stock=true&page_size=1`);
  expect(listing.ok()).toBeTruthy();
  const product: { slug: string; name: string } = (await listing.json()).items[0];

  await test.step("register", async () => {
    await page.goto(`/register?next=/products/${product.slug}`);
    await page.getByLabel("Full name").fill("Asha Verma");
    await page.getByLabel("Email").fill(`e2e.${Date.now()}@example.com`);
    await page.getByLabel("Password").fill("correct horse battery");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(new RegExp(`/products/${product.slug}$`));
  });

  await test.step("add to cart", async () => {
    const added = page.waitForResponse((r) => r.url().endsWith("/cart/items") && r.request().method() === "POST");
    await page.getByRole("button", { name: "Add to cart" }).first().click();
    expect((await added).ok()).toBeTruthy();
  });

  await test.step("check out", async () => {
    await page.goto("/checkout");
    await page.getByLabel("Mobile number").fill("9876543210");
    await page.getByLabel("House, building, street").fill("12 MG Road");
    await page.getByLabel("City").fill("Bengaluru");
    await page.getByLabel("State", { exact: true }).fill("Karnataka");
    await page.getByLabel("PIN code").fill("560001");
    await page.getByRole("button", { name: /^Place order/ }).click();

    await expect(page).toHaveURL(/\/orders\/MS[A-Z0-9-]+\?placed=1$/);
    await expect(page.getByText("Thank you, your order is placed")).toBeVisible();
    await expect(page.getByText(product.name).filter({ visible: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Pay now" })).toBeEnabled();
  });

  await test.step("cancel, which releases the stock", async () => {
    await page.getByRole("button", { name: "Cancel order" }).click();
    await page.getByRole("button", { name: "Yes, cancel" }).click();
    await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Pay now" })).toHaveCount(0);
  });
});
