import type { ScopedProjectRef } from "@t3tools/contracts/environment";
import { isTriagePrompt } from "@t3tools/shared/triagePrompt";
import { ChevronDownIcon } from "lucide-react";
import type { ReactNode } from "react";

import { openCommandPalette } from "~/commandPaletteBus";
import { type DraftId, useComposerDraftStore } from "~/composerDraftStore";
import { usePickThreadProject } from "~/hooks/usePickThreadProject";
import { useEnvironments } from "~/state/environments";
import { useSortedProjectGroups } from "../CommandPaletteLookups";
import { ComboboxTrigger } from "../ui/combobox";
import { ProjectPicker } from "./ProjectPicker";

/** The header's project name. Its own component, so project order changes do not re-render the header. */
export function ChatHeaderProjectPicker({
  draftId,
  projectRef,
  projectName,
  children,
}: {
  /** The unsent draft a pick moves. Null once the thread has started: a pick then opens a new one. */
  readonly draftId: DraftId | null;
  readonly projectRef: ScopedProjectRef;
  readonly projectName: string;
  readonly children: ReactNode;
}) {
  const { environments } = useEnvironments();
  const projectGroups = useSortedProjectGroups(
    new Map(environments.map((environment) => [environment.environmentId, environment.label])),
  );
  const pickThreadProject = usePickThreadProject();
  // A triage draft belongs to its machine, so a pick leaves it behind.
  const isTriageDraft = useComposerDraftStore(
    (store) => draftId !== null && isTriagePrompt(store.getComposerDraft(draftId)?.prompt ?? ""),
  );
  const movableDraftId = isTriageDraft ? null : draftId;

  return (
    <ProjectPicker
      projectGroups={projectGroups}
      activeProjectRef={projectRef}
      canPickActiveProject={movableDraftId === null}
      trigger={
        <ComboboxTrigger
          aria-label={projectName}
          render={
            <button
              type="button"
              data-abandons-rename
              className="inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1.5 rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring data-popup-open:text-foreground"
            />
          }
        >
          {children}
          <ChevronDownIcon aria-hidden className="size-3.5 shrink-0" />
        </ComboboxTrigger>
      }
      tooltip={projectName}
      align="start"
      onSelectProject={(project) => void pickThreadProject(movableDraftId, project)}
      onOpenAddProject={() => openCommandPalette({ open: "add-project", draftId: movableDraftId })}
    />
  );
}
