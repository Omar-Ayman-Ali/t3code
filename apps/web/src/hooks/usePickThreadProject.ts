import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";

import { type DraftId, useComposerDraftStore } from "../composerDraftStore";
import { moveDraftToProject } from "../lib/moveDraftToProject";
import { useNewThreadHandler } from "./useHandleNewThread";

/** Moves the unsent draft to the picked project, or opens a new thread there when there is none to move. */
export function usePickThreadProject() {
  const openProjectDraft = useNewThreadHandler();
  return async (draftId: DraftId | null, project: EnvironmentProject) => {
    if (draftId !== null && moveDraftToProject(draftId, project)) return;
    const projectRef = scopeProjectRef(project.environmentId, project.id);
    const group =
      draftId === null
        ? undefined
        : useComposerDraftStore.getState().getDraftSession(draftId)?.group;
    await (group ? openProjectDraft(projectRef, { group }) : openProjectDraft(projectRef));
  };
}
