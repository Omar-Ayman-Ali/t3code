import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { ProjectId } from "@t3tools/contracts/baseSchemas";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import type * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

// The draft route loads ChatView lazily; importing it here keeps its first transform out of the test's timeout.
import "~/components/ChatView";
import { DraftId, useComposerDraftStore } from "~/composerDraftStore";
import {
  ENVIRONMENT_ID,
  PROJECT_ID,
  answerRpc,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../../test/fakeEnvironment";
import { openApp } from "../../../test/openApp";

// The socket is the only fake layer.
vi.mock(
  "../../../../../packages/client-runtime/src/connection/driver.ts",
  async (importOriginal) => {
    const [actual, { fakeDriver }, Layer] = await Promise.all([
      importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
      import("../../../test/fakeEnvironment"),
      import("effect/Layer"),
    ]);
    return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
  },
);

it("starting without a project moves focus to the newly mounted No project trigger", async () => {
  const scratchProjectId = ProjectId.make("project-scratch");
  using _environment = installFakeEnvironment([], {
    extraProjects: [{ id: scratchProjectId, title: "scratch" }],
    scratchWorkspaceRoot: "/workspace/scratch",
  });
  using _scratchRpc = answerRpc(WS_METHODS.projectsEnsureScratch, () =>
    Effect.succeed({ projectId: scratchProjectId }),
  );

  const emptyDraft = DraftId.make("draft-scratch-focus-empty");
  useComposerDraftStore
    .getState()
    .setProjectDraftThreadId(scopeProjectRef(ENVIRONMENT_ID, PROJECT_ID), emptyDraft);

  await using _app = await openApp(`/draft/${emptyDraft}`);

  const startScratchButton = page.getByRole("button", { name: "or start without a project" });
  await expect.element(startScratchButton).toBeVisible();
  startScratchButton.element().focus();
  await userEvent.keyboard("{Enter}");

  await expect
    .element(page.getByRole("heading", { name: "What should we work on?" }))
    .toBeVisible();
  await vi.waitFor(() => {
    const trigger = document.querySelector<HTMLElement>("[data-draft-project-trigger]");
    expect(trigger?.textContent).toBe("No project");
    expect(document.activeElement).toBe(trigger);
  });
  await expect.element(page.getByRole("combobox", { name: "No project" }).last()).toHaveFocus();
});

it("lays a right-to-left project name out right to left in the project tooltip", async () => {
  const rtlProjectId = ProjectId.make("project-rtl");
  const projectTitle = "مشروع لوحة التحكم الرئيسية (النسخة 2)";
  using _environment = installFakeEnvironment([], {
    extraProjects: [{ id: rtlProjectId, title: projectTitle }],
  });

  const draftId = DraftId.make("draft-rtl-project-tooltip");
  useComposerDraftStore
    .getState()
    .setProjectDraftThreadId(scopeProjectRef(ENVIRONMENT_ID, rtlProjectId), draftId);

  await using _app = await openApp(`/draft/${draftId}`);

  // The header names the project first.
  const trigger = page.getByRole("combobox", { name: projectTitle }).last();
  await expect.element(trigger).toBeVisible();
  await trigger.hover();

  const tooltip = page.getByText(projectTitle, { exact: true }).last();
  await vi.waitFor(() => {
    expect(tooltip.element().closest("[data-slot='tooltip-popup']")).not.toBeNull();
  });
  expect(tooltip.element().closest("[dir]")?.getAttribute("dir")).toBe("rtl");
});

const OTHER_PROJECT_ID = ProjectId.make("project-other");
const extraProjects = [{ id: OTHER_PROJECT_ID, title: "Other project" }];

const headerPicker = () =>
  page.getByRole("navigation", { name: "Thread breadcrumb" }).getByRole("combobox");

function draftOnScreen(pathname: string) {
  const draftId = DraftId.make(pathname.replace("/draft/", ""));
  return { draftId, session: useComposerDraftStore.getState().getDraftSession(draftId) };
}

it.each([
  { pick: "another project", keys: "Other", projectId: OTHER_PROJECT_ID },
  { pick: "its own project", keys: "", projectId: PROJECT_ID },
])("opens a new thread when a started thread's header picks $pick", async ({ keys, projectId }) => {
  const thread = threadWithHistory("started", 1);
  using _environment = installFakeEnvironment([thread], { extraProjects });
  await using app = await openApp(`/${ENVIRONMENT_ID}/${thread.id}`);

  await headerPicker().click();
  await expect.element(page.getByRole("option", { name: "Other project" })).toBeVisible();
  await userEvent.keyboard(`${keys}{Enter}`);

  await vi.waitFor(() => {
    const { pathname } = app.router.state.location;
    expect(pathname).toMatch(/^\/draft\//);
    expect(draftOnScreen(pathname).session?.projectId).toBe(projectId);
  });
  await expect.element(page.getByRole("option", { name: "Other project" })).not.toBeInTheDocument();
});

it("moves a typed draft to the project its header picks and keeps the prompt", async () => {
  using _environment = installFakeEnvironment([], { extraProjects });
  const draftId = DraftId.make("draft-header-picker");
  const store = useComposerDraftStore.getState();
  store.setProjectDraftThreadId(scopeProjectRef(ENVIRONMENT_ID, PROJECT_ID), draftId);
  store.setPrompt(draftId, "Keep this prompt");
  await using app = await openApp(`/draft/${draftId}`);

  await headerPicker().click();
  await page.getByRole("option", { name: "Other project" }).click();

  await expect.element(headerPicker()).toHaveAccessibleName("Other project");
  expect(app.router.state.location.pathname).toBe(`/draft/${draftId}`);
  expect(draftOnScreen(`/draft/${draftId}`).session?.projectId).toBe(OTHER_PROJECT_ID);
  await expect.element(page.getByTestId("composer-editor")).toHaveTextContent("Keep this prompt");
});
