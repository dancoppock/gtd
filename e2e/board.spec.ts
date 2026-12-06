import { expect, test } from "@playwright/test";

const apiBaseURL = "http://127.0.0.1:3101";
const systemActiveStatusKey = "__system_active__";
const systemDoneStatusKey = "__system_done__";

async function resetBoardState() {
  const response = await fetch(`${apiBaseURL}/api/test/reset`, {
    method: "POST",
  });

  if (!response.ok) {
    throw new Error(`Failed to reset test board state: ${response.status}`);
  }
}

test.beforeEach(async ({ page }) => {
  await resetBoardState();
  await page.goto("/boards/default");
  await expect(page.getByRole("heading", { name: "System Board" })).toBeVisible();
});

test("loads the seeded kanban board", async ({ page }) => {
  await expect(page).toHaveTitle("GTD - System Board");
  await expect(page.getByRole("navigation", { name: "Pinned boards" }).getByRole("link", { name: "System Board" })).toBeVisible();
  await expect(page.getByTestId(`column-${systemActiveStatusKey}`)).toContainText("Design ticket modal");
  await expect(page.getByTestId(`column-${systemActiveStatusKey}`)).toContainText("Build board API route");
  await expect(page.getByTestId(`column-${systemDoneStatusKey}`)).toContainText("Seed default board");
});

test("remembers each board's column visibility when switching with the slash shortcut", async ({ page, request }) => {
  for (const name of ["Work", "Personal"]) {
    const response = await request.post(`${apiBaseURL}/api/boards`, {
      data: {
        name,
        columns: [{ name: "Todo", statusKey: "todo" }, { name: "Done", statusKey: "done" }],
      },
    });
    expect(response.ok()).toBe(true);
  }

  await page.goto("/boards/work");
  const collapseDone = page.getByRole("button", { name: "Collapse Done" });
  const expandDone = page.getByRole("button", { name: "Expand Done" });
  const collapseTodo = page.getByRole("button", { name: "Collapse Todo" });
  await collapseDone.click();
  await page.reload();
  await expect(expandDone).toBeVisible();
  await expect(collapseTodo).toBeVisible();
  await expect(page.getByTestId("column-body-done")).toHaveCount(0);

  async function switchBoard(name: string) {
    await page.keyboard.press("/");
    const finder = page.getByRole("combobox", { name: "Find a board" });
    await finder.fill(name);
    await finder.press("Enter");
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }

  await switchBoard("Personal");
  await expect(collapseDone).toBeVisible();
  await collapseTodo.click();

  await switchBoard("Work");
  await expect(expandDone).toBeVisible();
  await expect(collapseTodo).toBeVisible();
  await expandDone.click();
  await page.reload();
  await expect(collapseDone).toBeVisible();

  await switchBoard("Personal");
  await expect(page.getByRole("button", { name: "Expand Todo" })).toBeVisible();
  await expect(collapseDone).toBeVisible();
});

test("shares column visibility with new and already-open tabs", async ({ page, context }) => {
  await page.getByRole("button", { name: "Collapse Done" }).click();

  const newTab = await context.newPage();
  await newTab.goto("/boards/default");
  await expect(newTab.getByRole("button", { name: "Expand Done" })).toBeVisible();

  await newTab.getByRole("button", { name: "Collapse Active" }).click();
  await expect(page.getByRole("button", { name: "Expand Active" })).toBeVisible();

  await page.getByRole("button", { name: "Expand Done" }).click();
  await expect(newTab.getByRole("button", { name: "Collapse Done" })).toBeVisible();
  await expect(newTab.getByRole("button", { name: "Expand Active" })).toBeVisible();
});

test("toggles priority colour stripes per board while keeping expanded priority badges visible", async ({ page, request, context }) => {
  const response = await request.post(`${apiBaseURL}/api/boards`, {
    data: {
      name: "Work",
      columns: [{ name: "Todo", statusKey: "todo" }, { name: "Done", statusKey: "done" }],
    },
  });
  expect(response.ok()).toBe(true);

  async function openFullView(tab: typeof page) {
    await expect(tab.getByTestId("ticket-ticket_1")).toBeVisible();
    const fullView = tab.getByRole("button", { name: "Full ticket view" });
    if ((await fullView.getAttribute("aria-pressed")) === "false") {
      await tab.keyboard.press("Shift+C");
    }
    await expect(fullView).toHaveAttribute("aria-pressed", "true");
  }

  const stripeClass = /\bticket-card__content--priority-color\b/;
  const ticketContent = page.getByTestId("ticket-content-ticket_1");
  const priorityBadge = ticketContent.locator(".priority-badge");
  await expect(ticketContent).toHaveClass(stripeClass);
  await page.keyboard.press("Shift+P");
  await expect(ticketContent).not.toHaveClass(stripeClass);

  await openFullView(page);
  await expect(priorityBadge).toBeVisible();
  await expect(ticketContent).not.toHaveClass(stripeClass);

  await page.reload();
  await openFullView(page);
  await expect(ticketContent).not.toHaveClass(stripeClass);
  await expect(priorityBadge).toBeVisible();

  await page.keyboard.press("/");
  const finder = page.getByRole("combobox", { name: "Find a board" });
  await finder.fill("Work");
  await finder.press("Enter");
  await expect(page.getByRole("heading", { name: "Work", exact: true })).toBeVisible();
  await openFullView(page);
  await expect(ticketContent).toHaveClass(stripeClass);

  await page.keyboard.press("/");
  await finder.fill("System Board");
  await finder.press("Enter");
  await expect(page.getByRole("heading", { name: "System Board", exact: true })).toBeVisible();
  await openFullView(page);
  await expect(ticketContent).not.toHaveClass(stripeClass);

  const otherTab = await context.newPage();
  await otherTab.goto("/boards/default");
  const otherTicketContent = otherTab.getByTestId("ticket-content-ticket_1");
  await expect(otherTicketContent).toBeVisible();
  await expect(otherTicketContent).not.toHaveClass(stripeClass);
  await otherTab.keyboard.press("Shift+P");
  await expect(otherTicketContent).toHaveClass(stripeClass);
  await expect(ticketContent).toHaveClass(stripeClass);
  await expect(priorityBadge).toBeVisible();
});

test.describe("keyboard actions with hidden columns", () => {
  test.beforeEach(async ({ page, request }) => {
    const response = await request.post(`${apiBaseURL}/api/boards`, {
      data: {
        name: "Keyboard Board",
        columns: [
          { name: "Todo", statusKey: "todo" },
          { name: "Doing", statusKey: "in_progress" },
          { name: "Done", statusKey: "done" },
        ],
      },
    });
    expect(response.ok()).toBe(true);
    await page.goto("/boards/keyboard-board");
  });

  test("navigates between visible columns and enters the leftmost visible stack", async ({ page }) => {
    await page.getByRole("button", { name: "Collapse Todo" }).click();
    for (const key of ["ArrowDown", "ArrowUp"]) {
      await page.reload();
      await expect(page.getByRole("button", { name: "Expand Todo" })).toBeVisible();
      await expect(page.getByTestId("ticket-ticket_2")).toBeVisible();
      await page.keyboard.press(key);
      await expect(page.getByTestId("ticket-ticket_2")).toHaveAttribute("data-ticket-selected", "true");
    }

    await page.getByRole("button", { name: "Expand Todo" }).click();
    await page.getByRole("button", { name: "Collapse Doing" }).click();
    await page.getByTestId("ticket-content-ticket_1").click();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByTestId("ticket-ticket_3")).toHaveAttribute("data-ticket-selected", "true");
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByTestId("ticket-ticket_1")).toHaveAttribute("data-ticket-selected", "true");
  });

  for (const tagged of [false, true]) {
    test(`moves ${tagged ? "tagged tickets" : "a single ticket"} past a hidden column`, async ({ page, request }) => {
      if (tagged) {
        const response = await request.patch(`${apiBaseURL}/api/tickets/ticket_2`, {
          data: { statusKey: "todo" },
        });
        expect(response.ok()).toBe(true);
        await page.reload();
      }

      await page.getByRole("button", { name: "Collapse Doing" }).click();
      const movingTicketIds = tagged ? ["ticket_1", "ticket_2"] : ["ticket_1"];
      for (const ticketId of movingTicketIds) {
        await page.getByTestId(`ticket-content-${ticketId}`).click({ modifiers: tagged ? ["Shift"] : [] });
      }

      const moveResponses = movingTicketIds.map((ticketId) => page.waitForResponse((response) =>
        response.url().endsWith(`/api/tickets/${ticketId}/reposition`) && response.ok(),
      ));
      await page.keyboard.press("Meta+ArrowRight");
      for (const response of await Promise.all(moveResponses)) {
        expect(response.request().postDataJSON()).toMatchObject({ statusKey: "done" });
      }

      await page.reload();
      const done = page.getByTestId("column-body-done");
      for (const ticketId of movingTicketIds) {
        await expect(done.getByTestId(`ticket-${ticketId}`)).toBeVisible();
      }
    });
  }
});

test("opens the highlighted ticket edit modal with Command+Enter", async ({ page }) => {
  await page.getByTestId("ticket-content-ticket_1").click();
  await expect(page.getByTestId("ticket-ticket_1")).toHaveAttribute("data-ticket-selected", "true");

  await page.keyboard.press("Meta+Enter");

  await expect(page.getByRole("dialog", { name: "Edit Ticket" })).toBeVisible();
  await expect(page.getByTestId("ticket-modal-title-input")).toHaveValue("Design ticket modal");
});

test("Escape clears all tagged tickets and keeps the keyboard highlight", async ({ page }) => {
  const highlightedTicket = page.getByTestId("ticket-ticket_1");
  const taggedTickets = page.locator('[data-ticket-tagged="true"]');
  await page.getByTestId("ticket-content-ticket_1").click();
  await page.keyboard.press("Space");
  await page.getByTestId("ticket-content-ticket_2").click({ modifiers: ["Shift"] });
  await expect(taggedTickets).toHaveCount(2);

  await page.keyboard.press("Escape");

  await expect(taggedTickets).toHaveCount(0);
  await expect(highlightedTicket).toHaveAttribute("data-ticket-selected", "true");
});

test("keeps focus in the deletion dialog and activates the focused option with Return", async ({ page }) => {
  const ticket = page.getByTestId("ticket-ticket_1");
  const confirmation = page.getByRole("alertdialog", { name: "Delete ticket?" });
  const deleteButton = confirmation.getByRole("button", { name: "Delete" });
  const cancelButton = confirmation.getByRole("button", { name: "Cancel" });
  await page.getByTestId("ticket-content-ticket_1").click();

  await page.keyboard.press("Meta+Backspace");
  await expect(confirmation).toContainText("Design ticket modal");
  await expect(deleteButton).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(confirmation).toBeHidden();
  await expect(ticket).toBeVisible();

  await page.keyboard.press("Meta+Backspace");
  await expect(deleteButton).toBeFocused();
  for (const key of ["Tab", "Shift+Tab"]) {
    await page.keyboard.press(key);
    await expect(cancelButton).toBeFocused();
    await page.keyboard.press(key);
    await expect(deleteButton).toBeFocused();
  }
  await page.keyboard.press("Tab");
  await expect(cancelButton).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(confirmation).toBeHidden();
  await expect(ticket).toBeVisible();

  await page.keyboard.press("Meta+Backspace");
  await expect(deleteButton).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(confirmation).toBeHidden();
  await expect(ticket).toHaveCount(0);
  await expect(page.getByTestId("ticket-ticket_2")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("ticket-ticket_2")).toBeVisible();
  await expect(ticket).toHaveCount(0);
});

test("Escape closes the dialog during deletion and a failed response keeps it closed", async ({ page }) => {
  const allowResponse = Promise.withResolvers<void>();
  await page.route("**/api/tickets/ticket_1", async (route) => {
    await allowResponse.promise;
    await route.fulfill({ status: 500 });
  }, { times: 1 });
  const confirmation = page.getByRole("alertdialog", { name: "Delete ticket?" });
  await page.getByTestId("ticket-content-ticket_1").click();
  await page.keyboard.press("Meta+Backspace");
  await expect(confirmation.getByRole("button", { name: "Delete" })).toBeFocused();

  try {
    await page.keyboard.press("Enter");
    await expect(confirmation.getByRole("button", { name: "Deleting…" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(confirmation).toBeHidden();
  } finally {
    allowResponse.resolve();
  }

  await expect(page.getByRole("alert")).toContainText("One ticket could not be deleted");
  await expect(confirmation).toBeHidden();
  await expect(page.getByTestId("ticket-ticket_1")).toBeVisible();
});

test("deletes all tagged tickets with one confirmation", async ({ page }) => {
  await page.getByTestId("ticket-content-ticket_3").click();
  await page.getByTestId("ticket-content-ticket_1").click({ modifiers: ["Shift"] });
  await page.getByTestId("ticket-content-ticket_2").click({ modifiers: ["Shift"] });

  await page.keyboard.press("Meta+Backspace");
  const confirmation = page.getByRole("alertdialog", { name: "Delete tickets?" });
  await expect(confirmation).toContainText("2 selected tickets");
  await confirmation.getByRole("button", { name: "Delete" }).click();
  await expect(confirmation).toBeHidden();
  await expect(page.getByTestId("ticket-ticket_1")).toHaveCount(0);
  await expect(page.getByTestId("ticket-ticket_2")).toHaveCount(0);
  await expect(page.getByTestId("ticket-ticket_3")).toBeVisible();
});

test("retries only the tickets that failed to delete", async ({ page }) => {
  await page.route("**/api/tickets/ticket_2", async (route) => {
    if (route.request().method() === "DELETE") {
      await route.fulfill({ status: 500 });
    } else {
      await route.continue();
    }
  }, { times: 1 });
  await page.getByTestId("ticket-content-ticket_1").click({ modifiers: ["Shift"] });
  await page.getByTestId("ticket-content-ticket_2").click({ modifiers: ["Shift"] });

  await page.keyboard.press("Meta+Backspace");
  await expect(page.getByRole("alertdialog", { name: "Delete tickets?" })).toBeVisible();
  await page.keyboard.press("Enter");
  const retryConfirmation = page.getByRole("alertdialog", { name: "Delete ticket?" });
  await expect(retryConfirmation.getByRole("alert")).toContainText("One ticket could not be deleted");
  await expect(retryConfirmation).toContainText("Build board API route");

  await page.keyboard.press("Enter");
  await expect(retryConfirmation).toBeHidden();
  await expect(page.getByTestId("ticket-ticket_1")).toHaveCount(0);
  await expect(page.getByTestId("ticket-ticket_2")).toHaveCount(0);
  await expect(page.getByTestId("ticket-ticket_3")).toBeVisible();
});

test("confirms deletion from the ticket editor and preserves edits on cancel", async ({ page }) => {
  await page.getByTestId("ticket-content-ticket_1").click();
  await page.keyboard.press("Meta+Enter");
  const editor = page.getByRole("dialog", { name: "Edit Ticket" });
  const titleField = editor.getByTestId("ticket-modal-title-input");
  await titleField.fill("Unsaved title");
  const deleteButton = editor.getByRole("button", { name: "Delete ticket" });
  const confirmation = page.getByRole("alertdialog", { name: "Delete ticket?" });

  await deleteButton.click();
  await expect(confirmation).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(confirmation).toBeHidden();
  await expect(titleField).toHaveValue("Unsaved title");
  await expect(deleteButton).toBeFocused();
  await deleteButton.click();
  await confirmation.getByRole("button", { name: "Delete" }).click();
  await expect(editor).toBeHidden();
  await expect(page.getByTestId("ticket-ticket_1")).toHaveCount(0);
});

for (const shortcut of ["n", "o", "Shift+N", "Shift+O"]) {
  test(`creates a medium-priority ticket with ${shortcut}`, async ({ page }) => {
    await page.getByTestId("ticket-content-ticket_1").click();
    await page.keyboard.press(shortcut);
    const draftTitle = page.getByRole("textbox", { name: "New ticket title" });
    await expect(draftTitle).toBeFocused();
    await expect(draftTitle).toHaveValue("");
    await draftTitle.fill("Keyboard-created ticket");

    const created = page.waitForResponse((response) =>
      response.request().method() === "POST" && response.url().endsWith("/api/boards/board_default/tickets"),
    );
    await draftTitle.press("Enter");

    const response = await created;
    expect(response.ok()).toBe(true);
    const ticket = await response.json();
    expect(ticket.priority).toBe("medium");
    expect(ticket.title).toBe("Keyboard-created ticket");
    await expect(draftTitle).toBeHidden();
    await expect(page.getByTestId(`ticket-${ticket.id}`)).toHaveAttribute("data-ticket-selected", "true");
    const ticketIds = await page.getByTestId(`column-body-${systemActiveStatusKey}`)
      .locator("[data-ticket-id]")
      .evaluateAll((cards) => cards.map((card) => card.getAttribute("data-ticket-id")));
    expect(ticketIds.indexOf(ticket.id) - ticketIds.indexOf("ticket_1")).toBe(shortcut.startsWith("Shift") ? -1 : 1);
  });
}

test("Escape discards an empty shortcut draft without saving or deleting a ticket", async ({ page }) => {
  const ticketWrites: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/") && request.url().includes("/tickets") && request.method() !== "GET") {
      ticketWrites.push(request.method());
    }
  });
  await page.getByTestId("ticket-content-ticket_1").click();
  await page.keyboard.press("o");
  const draftTitle = page.getByRole("textbox", { name: "New ticket title" });
  await expect(draftTitle).toBeFocused();
  await expect(draftTitle).toHaveValue("");
  await draftTitle.fill("Changed my mind");
  await draftTitle.clear();
  await draftTitle.press("Escape");

  await expect(draftTitle).toBeHidden();
  await expect(page.getByTestId("ticket-ticket_1")).toHaveAttribute("data-ticket-selected", "true");
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("ticket-ticket_1")).toBeVisible();
  await expect(page.getByRole("heading", { name: "New ticket", exact: true })).toHaveCount(0);
  expect(ticketWrites).toEqual([]);
});

test("Escape discards a non-empty shortcut draft and preserves an existing ticket", async ({ page }) => {
  const ticketWrites: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/") && request.url().includes("/tickets") && request.method() !== "GET") {
      ticketWrites.push(request.method());
    }
  });
  await page.getByTestId("ticket-content-ticket_1").click();
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  const existingTitle = page.getByTestId("ticket-title-input-ticket_1");
  await existingTitle.fill("Discard this title edit");
  await existingTitle.press("Escape");
  await expect(page.getByTestId("ticket-title-ticket_1")).toContainText("Design ticket modal");
  await expect(page.getByTestId("ticket-ticket_1")).toHaveAttribute("data-ticket-tagged", "true");

  await page.keyboard.press("n");
  const draftTitle = page.getByRole("textbox", { name: "New ticket title" });
  await draftTitle.fill("Discard these edits");
  await draftTitle.press("Escape");
  await expect(draftTitle).toBeHidden();
  await expect(page.getByTestId("ticket-ticket_1")).toHaveAttribute("data-ticket-tagged", "true");
  await page.reload();
  await expect(page.getByTestId("ticket-title-ticket_1")).toContainText("Design ticket modal");
  await expect(page.getByRole("heading", { name: "New ticket", exact: true })).toHaveCount(0);
  await expect(page.getByText("Discard these edits", { exact: true })).toHaveCount(0);
  expect(ticketWrites).toEqual([]);
});

test("filters tickets by priority, label, and search text", async ({ page }) => {
  await page.getByRole("button", { name: "Expand filters panel" }).click();
  await page.getByTestId("priority-filter-highest").click({ force: true });
  await page.getByTestId("label-filter-backend").click({ force: true });
  await page.getByTestId("filters-search").fill("route");

  await expect(page.getByText("Build board API route")).toBeVisible();
  await expect(page.getByText("Design ticket modal")).not.toBeVisible();
  await expect(page.getByText("Seed default board")).not.toBeVisible();

  await page.getByTestId("clear-filters").click();
  await expect(page.getByText("Design ticket modal")).toBeVisible();
});

test("creates a ticket and persists it after reload", async ({ page }) => {
  await page.getByRole("button", { name: "New Ticket" }).click();
  await expect(page.getByRole("dialog", { name: "Create Ticket" })).toBeVisible();

  await page.getByTestId("ticket-modal-title-input").fill("Automation smoke ticket");
  await page.getByTestId("ticket-modal-description-input").fill("Created by Playwright smoke test.");
  await page.getByLabel("Priority").selectOption("high");
  await page.getByTestId("ticket-modal-labels-input").fill("qa, automation");
  await page.getByTestId("ticket-modal-submit").click();

  await expect(page.getByTestId(`column-${systemActiveStatusKey}`)).toContainText("Automation smoke ticket");

  await page.reload();
  await expect(page.getByTestId(`column-${systemActiveStatusKey}`)).toContainText("Automation smoke ticket");
});

test("drags a ticket into another column and keeps it there after reload", async ({ page }) => {
  const ticketCard = page.getByTestId("ticket-ticket_1");
  const dragHandle = ticketCard.locator(".ticket-card__rail");
  const targetColumn = page.getByTestId(`column-body-${systemDoneStatusKey}`);
  const handleBox = await dragHandle.boundingBox();
  const targetBox = await targetColumn.boundingBox();

  if (!handleBox || !targetBox) {
    throw new Error("Drag source or target is not visible");
  }

  await page.mouse.move(
    handleBox.x + handleBox.width / 2,
    handleBox.y + handleBox.height / 2,
  );
  await page.mouse.down();

  const repositionResponse = page.waitForResponse((response) =>
    response.url().includes("/api/tickets/ticket_1/reposition") && response.ok(),
  );

  await page.mouse.move(
    targetBox.x + targetBox.width / 2,
    targetBox.y + Math.min(48, targetBox.height / 2),
    { steps: 20 },
  );
  await page.mouse.up();
  await repositionResponse;

  await expect(page.getByTestId(`column-${systemDoneStatusKey}`)).toContainText("Design ticket modal");
  await expect(page.getByTestId(`column-${systemActiveStatusKey}`)).not.toContainText("Design ticket modal");

  await page.reload();
  await expect(page.getByTestId(`column-${systemDoneStatusKey}`)).toContainText("Design ticket modal");
});

test("drops a ticket near the edge of an empty column and keeps it there after reload", async ({ page, request }) => {
  await page.setViewportSize({ width: 900, height: 1200 });
  for (const ticketId of ["ticket_1", "ticket_2"]) {
    const response = await request.patch(`${apiBaseURL}/api/tickets/${ticketId}`, {
      data: { statusKey: "done" },
    });
    expect(response.ok()).toBe(true);
  }
  await page.reload();

  const targetColumn = page.getByTestId(`column-body-${systemActiveStatusKey}`);
  const ticket = page.getByTestId("ticket-ticket_1");
  await expect(targetColumn.getByTestId(/^ticket-ticket_/)).toHaveCount(0);
  await expect(ticket).toBeVisible();

  const handleBox = await ticket.locator(".ticket-card__rail").boundingBox();
  const targetBox = await targetColumn.boundingBox();
  if (!handleBox || !targetBox) {
    throw new Error("Drag source or target is not visible");
  }

  const handleX = handleBox.x + handleBox.width / 2;
  await page.mouse.move(handleX, handleBox.y + handleBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(handleX, targetBox.y + targetBox.height - 10, { steps: 20 });

  const repositionResponse = page.waitForResponse((response) =>
    response.url().endsWith("/api/tickets/ticket_1/reposition") && response.ok(),
    { timeout: 5_000 },
  );
  await page.mouse.up();
  await repositionResponse;

  await expect(targetColumn.getByTestId("ticket-ticket_1")).toBeVisible();
  await page.reload();
  await expect(targetColumn.getByTestId("ticket-ticket_1")).toBeVisible();
});

test("archives done tickets and keeps them hidden after reload", async ({ page }) => {
  const archiveResponse = page.waitForResponse((response) =>
    response.url().includes("/api/boards/board_default/archive-done") && response.ok(),
  );

  await page.getByTestId(`column-archive-${systemDoneStatusKey}`).click();
  await archiveResponse;

  await expect(page.getByTestId(`column-${systemDoneStatusKey}`)).not.toContainText("Seed default board");
  await expect(page.getByTestId(`column-${systemDoneStatusKey}`).getByRole("heading", { name: "Done" })).toHaveAttribute("title", "0 tickets");

  await page.reload();
  await expect(page.getByTestId(`column-${systemDoneStatusKey}`)).not.toContainText("Seed default board");
  await expect(page.getByTestId(`column-${systemDoneStatusKey}`).getByRole("heading", { name: "Done" })).toHaveAttribute("title", "0 tickets");
});

test("navigates to labels and manages them globally", async ({ page }) => {
  await page.getByRole("link", { name: "Labels" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Labels" })).toBeVisible();
  await expect(page.getByTestId("label-row-backend")).toBeVisible();
  await expect(page.getByTestId("label-row-backend")).toContainText("(2 active tickets, 0 archived)");

  await page.getByTestId("label-edit-frontend").click();
  await page.getByTestId("label-input-label_frontend").fill("ux");
  await page.getByTestId("label-save-label_frontend").click();
  await expect(page.getByTestId("label-row-ux")).toBeVisible();

  await page.getByTestId("label-delete-backend").click();
  await expect(page.getByRole("alertdialog", { name: "Delete label?" })).toContainText("backend");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("label-row-backend")).toHaveCount(0);

  await page.getByRole("navigation", { name: "Pinned boards" }).getByRole("link", { name: "System Board" }).click();
  await page.getByRole("button", { name: "Expand filters panel" }).click();
  await expect(page.getByTestId("label-filter-ux")).toBeVisible();
  await expect(page.getByTestId("label-filter-backend")).toHaveCount(0);
});

test("confirms before deleting a board", async ({ page, request }) => {
  const response = await request.post(`${apiBaseURL}/api/boards`, {
    data: { name: "Temporary Board", columns: [{ name: "Todo", statusKey: "todo" }] },
  });
  expect(response.ok()).toBe(true);
  await page.goto("/boards/temporary-board/edit");

  const deleteBoard = page.getByRole("button", { name: "Delete Board" });
  const confirmation = page.getByRole("alertdialog", { name: "Delete board?" });
  await deleteBoard.click();
  await expect(confirmation).toContainText("Temporary Board");
  await page.keyboard.press("Escape");
  await expect(confirmation).toBeHidden();
  await expect(deleteBoard).toBeFocused();

  await deleteBoard.click();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/boards$/);
  await expect(page.getByText("Temporary Board")).toHaveCount(0);
});

test("creates a filtered board from the boards page", async ({ page }) => {
  await page.getByRole("link", { name: "Boards" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Boards" })).toBeVisible();
  await page.getByRole("link", { name: "Create Board" }).click();

  await page.getByTestId("board-name-input").fill("Frontend Work");
  await page.getByTestId("board-description-input").fill("Only show frontend tickets");
  await expect(page.getByTestId("board-pinned-input")).not.toBeChecked();
  await expect(page.getByTestId("board-priority-colors-input")).toBeChecked();
  await page.getByRole("checkbox", { name: "frontend" }).click({ force: true });
  await page.getByTestId("board-default-label-input").selectOption("label_frontend");
  await page.getByRole("button", { name: "Create Board" }).click();

  await expect(page).toHaveURL(/\/boards\/frontend-work$/);
  await expect(page.getByRole("heading", { name: "Frontend Work" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Pinned boards" }).getByRole("link", { name: "Frontend Work" })).toHaveCount(0);
  await expect(page.getByTestId("ticket-content-ticket_1")).toHaveClass(/ticket-card__content--priority-color/);
  await expect(page.getByTestId("column-todo")).toContainText("Design ticket modal");
  await expect(page.getByTestId("column-in_progress")).not.toContainText("Build board API route");
  await expect(page.getByTestId("column-done")).not.toContainText("Seed default board");
});

test("can disable priority color stripes from board settings", async ({ page }) => {
  await page.getByRole("link", { name: "Edit Board" }).click();
  await page.getByTestId("board-priority-colors-input").uncheck({ force: true });
  await page.getByRole("button", { name: "Save Board" }).click();

  await expect(page).toHaveURL(/\/boards$/);
  await page.getByRole("link", { name: "Open System Board" }).click();

  await expect(page).toHaveURL(/\/boards\/default$/);
  const ticketContent = page.getByTestId("ticket-content-ticket_1");
  await expect(ticketContent).toBeVisible();
  await expect(ticketContent).not.toHaveClass(/\bticket-card__content--priority-color\b/);
  await page.keyboard.press("Shift+P");
  await expect(ticketContent).toHaveClass(/\bticket-card__content--priority-color\b/);
});

test("shows pinned boards in the header navigation", async ({ page }) => {
  await page.getByRole("link", { name: "Boards" }).click();
  await page.getByRole("link", { name: "Create Board" }).click();

  await page.getByTestId("board-name-input").fill("Pinned Ops");
  await page.getByTestId("board-description-input").fill("Pinned operations board");
  await page.getByTestId("board-pinned-input").check({ force: true });
  await page.getByRole("button", { name: "Create Board" }).click();

  await expect(page).toHaveURL(/\/boards\/pinned-ops$/);
  await expect(page.getByRole("navigation", { name: "Pinned boards" }).getByRole("link", { name: "Pinned Ops" })).toBeVisible();

  await page.getByRole("link", { name: "System Board" }).click();
  await expect(page).toHaveURL(/\/boards\/default$/);

  await page.getByRole("navigation", { name: "Pinned boards" }).getByRole("link", { name: "Pinned Ops" }).click();
  await expect(page).toHaveURL(/\/boards\/pinned-ops$/);
});

test("opens a board by clicking its row on the boards page", async ({ page }) => {
  await page.getByRole("link", { name: "Boards" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Boards" })).toBeVisible();

  const boardRow = page.getByTestId("board-row-default");
  const rowBox = await boardRow.boundingBox();

  if (!rowBox) {
    throw new Error("Default board row is not visible");
  }

  await page.mouse.click(rowBox.x + 24, rowBox.y + rowBox.height / 2);

  await expect(page).toHaveURL(/\/boards\/default$/);
  await expect(page.getByRole("heading", { name: "System Board" })).toBeVisible();
});

test("opens boards from the Home finder", async ({ page }) => {
  await page.getByRole("link", { name: "Boards" }).click();
  await page.getByRole("link", { name: "Create Board" }).click();

  await page.getByTestId("board-name-input").fill("Operations");
  await page.getByTestId("board-description-input").fill("Ops queue");
  await page.getByRole("button", { name: "Create Board" }).click();

  await expect(page).toHaveURL(/\/boards\/operations$/);
  await expect(page.getByRole("heading", { name: "Operations" })).toBeVisible();

  await page.getByRole("link", { name: "Home" }).click();
  await page.getByRole("combobox", { name: "Find a board" }).fill("operations");
  await page.getByRole("option", { name: "BOARD Operations /operations" }).click();

  await expect(page).toHaveURL(/\/boards\/operations$/);
  await expect(page.getByRole("heading", { name: "Operations" })).toBeVisible();
});

test("creates a board with a brand-new custom status", async ({ page }) => {
  await page.getByRole("link", { name: "Boards" }).click();
  await page.getByRole("link", { name: "Create Board" }).click();

  await page.getByTestId("board-name-input").fill("Support");
  await page.getByTestId("board-description-input").fill("Support workflow");
  await page.getByRole("button", { name: "Add Column" }).click();

  await page.getByLabel("Status").nth(3).selectOption({ label: "Create new status..." });
  await expect(page.getByRole("dialog", { name: "Create Status" })).toBeVisible();
  await page.getByTestId("status-modal-name-input").fill("Blocked");
  await page.getByTestId("status-modal-submit").click();

  await page.getByRole("button", { name: "Create Board" }).click();

  await expect(page).toHaveURL(/\/boards\/support$/);
  await expect(page.getByRole("heading", { name: "Support" })).toBeVisible();
  await expect(page.getByTestId("column-blocked")).toBeVisible();
});
