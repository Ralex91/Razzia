import { expect, test } from "@razzia/e2e/utils/fixtures"
import { t } from "@razzia/e2e/utils/i18n"
import { createGame } from "@razzia/e2e/utils/manager"

test("joins directly with the username from the join link", async ({
  page: manager,
  newPage,
}) => {
  const pin = await createGame(manager)
  const player = await newPage()

  await player.goto(`/?pin=${pin}&username=Alice`)

  await expect(player.getByText(t("game:waitingForPlayers"))).toBeVisible()
  await expect(manager.getByText("Alice", { exact: true })).toBeVisible()
})

test("keeps the username from the link editable when it is refused", async ({
  page: manager,
  newPage,
}) => {
  const pin = await createGame(manager)
  const alice = await newPage()
  const other = await newPage()

  await alice.goto(`/?pin=${pin}&username=Alice`)
  await expect(alice.getByText(t("game:waitingForPlayers"))).toBeVisible()

  await other.goto(`/?pin=${pin}&username=Alice`)

  await expect(other.getByText(t("errors:auth.usernameTaken"))).toBeVisible()
  await expect(
    other.getByPlaceholder(t("game:usernamePlaceholder")),
  ).toHaveValue("Alice")
})
