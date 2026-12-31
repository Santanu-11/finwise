import { expect, test } from "@playwright/test";
import { api, newUser } from "./helpers";

test("the category follows the note, until somebody chooses one", async ({ page }) => {
  await newUser(page, "category");
  const category = page.getByLabel("Category");
  await page.getByLabel(/^Note/).fill("Sri Balaji Medicals");
  await expect(category).toHaveValue("Health");
  await expect(page.getByText("Chosen from your note")).toBeVisible();

  await category.selectOption("Other");
  await page.getByLabel(/^Note/).fill("UPI/99/SRI BALAJI MEDICALS/ybl");
  await page.getByLabel("Amount").fill("120");
  await page.waitForTimeout(700);
  await expect(category).toHaveValue("Other");
  await page.getByRole("button", { name: "Add Expense" }).click();

  await expect(page.getByLabel("Amount")).toHaveValue("");
  await page.getByLabel(/^Note/).fill("Sri Balaji Medicals");
  await expect(category).toHaveValue("Other");
  await expect(page.getByText("The same as last time")).toBeVisible();
});

test("a bank's CSV without categories gets them from the narration", async ({ page }) => {
  await newUser(page, "bankcsv");
  const csv = "Date,Narration,Amount\n15/12/2026,UPI/DR/1234/SWIGGY/YESB/swiggy@ybl,250\n16/12/2026,UPI/32415,80\n";
  await page.locator("#csvUpload").setInputFiles({ name: "bank.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByText("1 category chosen from the notes.")).toBeVisible();
  await page.getByRole("button", { name: "Import 2 expenses" }).click();
  await expect(page.getByText("2 expenses imported.")).toBeVisible();
  const { expenses } = (await api(page, "GET", "/api/expenses")).body;
  expect(expenses.map((e: { category: string }) => e.category).sort()).toEqual(["Food", "Other"]);
  expect((await api(page, "POST", "/api/categorize", { notes: [] })).status).toBe(400);
});
