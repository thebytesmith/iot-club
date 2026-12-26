import type { FieldErrors, UseFormRegister } from "react-hook-form";
import type { updateEventSchema } from "@iot-club/shared";
import type { z } from "zod";
import { Input, Textarea } from "../../../components/ui/Primitives";
import { fromLocalDateTimeInput } from "../../../lib/date-input";

export type UpdateEventInput = z.input<typeof updateEventSchema>;

export function toNullableText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function toNullableNumber(value: string): number | null {
  const trimmed = value.trim();
  return trimmed ? Number(trimmed) : null;
}

export function toNullableIsoDate(value: string): string | null {
  return value ? fromLocalDateTimeInput(value) : null;
}

export function EventEditWorkshopSection({
  instructorName,
  setInstructorName,
  instructorOrg,
  setInstructorOrg,
  instructorBio,
  setInstructorBio,
  onExtraDirty,
  register,
  errors,
}: {
  instructorName: string;
  setInstructorName: (v: string) => void;
  instructorOrg: string;
  setInstructorOrg: (v: string) => void;
  instructorBio: string;
  setInstructorBio: (v: string) => void;
  onExtraDirty: () => void;
  register: UseFormRegister<UpdateEventInput>;
  errors: FieldErrors<UpdateEventInput>;
}) {
  return (
    <div className="space-y-3 rounded-md border border-line bg-subtle p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
        Workshop / Session Details
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Input
          label="Instructor Name"
          value={instructorName}
          onChange={(e) => {
            setInstructorName(e.target.value);
            onExtraDirty();
          }}
        />
        <Input
          label="Instructor Organization"
          value={instructorOrg}
          onChange={(e) => {
            setInstructorOrg(e.target.value);
            onExtraDirty();
          }}
        />
        <Input
          label="Instructor Bio"
          value={instructorBio}
          onChange={(e) => {
            setInstructorBio(e.target.value);
            onExtraDirty();
          }}
        />
      </div>
      <Input
        label="Prerequisites"
        error={errors.prerequisites?.message}
        {...register("prerequisites", { setValueAs: toNullableText })}
      />
      <Input
        label="Tools / Software Required"
        error={errors.toolsRequired?.message}
        {...register("toolsRequired", { setValueAs: toNullableText })}
      />
      <Input
        label="Resources URL (https://, gated to confirmed attendees)"
        placeholder="https://github.com/..."
        error={errors.resourcesUrl?.message}
        {...register("resourcesUrl", { setValueAs: toNullableText })}
      />
      <label className="inline-flex items-center gap-2 text-sm text-ink-primary">
        <input type="checkbox" {...register("certificateAvailable")} />
        Certificate available for attendees
      </label>
    </div>
  );
}

export function EventEditCompetitionSection({
  tracksText,
  setTracksText,
  onExtraDirty,
  register,
  errors,
}: {
  tracksText: string;
  setTracksText: (v: string) => void;
  onExtraDirty: () => void;
  register: UseFormRegister<UpdateEventInput>;
  errors: FieldErrors<UpdateEventInput>;
}) {
  return (
    <div className="space-y-3 rounded-md border border-line bg-subtle p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-ink-secondary">
        Competition / Hackathon Details
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Input
          label="Min Team Size"
          type="number"
          min={1}
          max={20}
          error={errors.minTeamSize?.message}
          {...register("minTeamSize", { setValueAs: toNullableNumber })}
        />
        <Input
          label="Max Team Size"
          type="number"
          min={1}
          max={20}
          error={errors.maxTeamSize?.message}
          {...register("maxTeamSize", { setValueAs: toNullableNumber })}
        />
        <Input
          label="Submission Deadline"
          type="datetime-local"
          error={errors.submissionDeadline?.message}
          {...register("submissionDeadline", { setValueAs: toNullableIsoDate })}
        />
      </div>
      <Input
        label="Tracks (comma-separated)"
        placeholder="Embedded AI, Smart Campus, Robotics"
        value={tracksText}
        onChange={(e) => {
          setTracksText(e.target.value);
          onExtraDirty();
        }}
      />
      <Textarea
        label="Prizes"
        error={errors.prizes?.message}
        {...register("prizes", { setValueAs: toNullableText })}
      />
      <Textarea
        label="Judging Rubric"
        error={errors.judgingRubric?.message}
        {...register("judgingRubric", { setValueAs: toNullableText })}
      />
      <Input
        label="Rules URL (https://)"
        placeholder="https://..."
        error={errors.rulesUrl?.message}
        {...register("rulesUrl", { setValueAs: toNullableText })}
      />
    </div>
  );
}
