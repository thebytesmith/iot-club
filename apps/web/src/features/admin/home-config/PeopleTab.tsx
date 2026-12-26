import type { Dispatch, SetStateAction } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { UpdateHomePageConfigInput } from "@iot-club/shared";
import {
  Button,
  Card,
  Input,
  StatusBadge,
} from "../../../components/ui/Primitives";

export function PeopleTab({
  draft,
  setDraft,
  onAddPerson,
  onEditPerson,
}: {
  draft: UpdateHomePageConfigInput;
  setDraft: Dispatch<SetStateAction<UpdateHomePageConfigInput>>;
  onAddPerson: () => void;
  onEditPerson: (index: number) => void;
}) {
  const movePerson = (index: number, direction: -1 | 1) => {
    setDraft((prev) => {
      const list = [...prev.peopleSection.people];
      const nextIdx = index + direction;
      if (nextIdx < 0 || nextIdx >= list.length) return prev;
      const cur = list[index];
      const target = list[nextIdx];
      if (!cur || !target) return prev;
      list[index] = target;
      list[nextIdx] = cur;
      return {
        ...prev,
        peopleSection: {
          ...prev.peopleSection,
          people: list.map((p, idx) => ({ ...p, order: idx })),
        },
      };
    });
  };

  const removePerson = (index: number) => {
    setDraft((prev) => ({
      ...prev,
      peopleSection: {
        ...prev.peopleSection,
        people: prev.peopleSection.people
          .filter((_, idx) => idx !== index)
          .map((p, idx) => ({ ...p, order: idx })),
      },
    }));
  };

  return (
    <Card className="space-y-5">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Input
          label="People Section Title"
          value={draft.peopleSection.title}
          onChange={(e) => {
            setDraft((p) => ({
              ...p,
              peopleSection: { ...p.peopleSection, title: e.target.value },
            }));
          }}
        />
        <Input
          label="People Section Subtitle"
          value={draft.peopleSection.subtitle}
          onChange={(e) => {
            setDraft((p) => ({
              ...p,
              peopleSection: {
                ...p.peopleSection,
                subtitle: e.target.value,
              },
            }));
          }}
        />
      </div>

      <div className="flex items-center justify-between border-t border-line pt-4">
        <h2 className="text-base font-semibold text-ink-primary">
          Configured People ({draft.peopleSection.people.length})
        </h2>
        <Button size="sm" onClick={onAddPerson}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Person
        </Button>
      </div>

      {draft.peopleSection.people.length === 0 ? (
        <p className="text-sm text-ink-secondary">
          No people added yet. Click &ldquo;Add Person&rdquo; to add faculty
          advisors or student leads.
        </p>
      ) : (
        <div className="space-y-3">
          {draft.peopleSection.people.map((person, idx) => (
            <div
              key={person.id}
              className="flex flex-col gap-3 rounded-md border border-line p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3">
                <img
                  src={person.imageUrl}
                  alt={person.name}
                  className="h-14 w-14 rounded border border-line object-cover object-top"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink-primary">
                      {person.name}
                    </span>
                    <StatusBadge
                      tone={person.group === "faculty" ? "accent" : "info"}
                    >
                      {person.group}
                    </StatusBadge>
                    <StatusBadge
                      tone={person.canConnect ? "success" : "neutral"}
                    >
                      {person.canConnect ? "Connect On" : "Connect Off"}
                    </StatusBadge>
                  </div>
                  <p className="text-xs text-ink-secondary">{person.role}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Move person up"
                  disabled={idx === 0}
                  onClick={() => {
                    movePerson(idx, -1);
                  }}
                >
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Move person down"
                  disabled={idx === draft.peopleSection.people.length - 1}
                  onClick={() => {
                    movePerson(idx, 1);
                  }}
                >
                  <ArrowDown className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    onEditPerson(idx);
                  }}
                >
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  aria-label={`Remove ${person.name}`}
                  onClick={() => {
                    removePerson(idx);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
