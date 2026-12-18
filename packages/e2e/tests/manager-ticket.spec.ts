import type { APIRequestContext } from "@playwright/test"
import { MANAGER_PASSWORD } from "@razzia/e2e/utils/constants"
import { expect, test } from "@razzia/e2e/utils/fixtures"
import { t } from "@razzia/e2e/utils/i18n"

const askTicket = async (request: APIRequestContext) => {
  const response = await request.post("/api/auth/manager/ticket", {
    data: { password: MANAGER_PASSWORD },
  })

  expect(response.ok()).toBe(true)

  const { ticket } = (await response.json()) as { ticket: string }

  return ticket
}

test("opens the manager logged in with a ticket, once", async ({
  page,
  browser,
  request,
}) => {
  const ticket = await askTicket(request)

  await page.goto(`/manager?ticket=${ticket}`)

  await expect(page).toHaveURL(/\/manager\/config$/u)
  await expect(page.getByText(t("manager:configurationsTitle"))).toBeVisible()

  // The same ticket does not work a second time
  const other = await browser.newPage()

  await other.goto(`/manager?ticket=${ticket}`)

  await expect(other.getByText(t("errors:manager.invalidTicket"))).toBeVisible()
  await expect(other).toHaveURL(/\/manager$/u)
  await expect(
    other.getByPlaceholder(t("manager:passwordPlaceholder")),
  ).toBeVisible()
  await other.close()
})

test("refuses a forged ticket", async ({ page }) => {
  await page.goto("/manager?ticket=forged")

  await expect(page.getByText(t("errors:manager.invalidTicket"))).toBeVisible()
  await expect(page).toHaveURL(/\/manager$/u)
})
