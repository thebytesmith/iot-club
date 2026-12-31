import { Plus, Trash2 } from "lucide-react";
import {
  isDepartmentAllowed,
  isEnrollmentRequired,
  normalizeIndianMobilePhone,
  type HackathonEligibility,
  type HackathonLeaderInput,
  type HackathonTeammateInput,
  type UserPublicDto,
} from "@iot-club/shared";
import { Button, Input, Select } from "../../../components/ui/Primitives";

function DepartmentBranchField({
  value,
  onChange,
  eligibility = "open",
  allowedDepartments = [],
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  eligibility?: HackathonEligibility;
  allowedDepartments?: string[] | undefined;
  disabled?: boolean;
}) {
  const isCollegeRestricted =
    eligibility === "college_only" || eligibility === "college";
  if (allowedDepartments.length === 1) {
    return (
      <Input
        label={isCollegeRestricted ? "College / Institute *" : "Department *"}
        value={allowedDepartments[0]}
        readOnly
        disabled
        hint={
          eligibility === "department_only"
            ? "Auto-filled for this department-only hackathon"
            : `Open to ${allowedDepartments[0]} students`
        }
      />
    );
  }
  if (allowedDepartments.length > 1) {
    return (
      <Select
        label={isCollegeRestricted ? "College / Institute *" : "Department *"}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          onChange(e.target.value);
        }}
      >
        <option value="">Select department...</option>
        {allowedDepartments.map((dept) => (
          <option key={dept} value={dept}>
            {dept}
          </option>
        ))}
      </Select>
    );
  }
  return (
    <Input
      label="Branch (optional)"
      placeholder="CSE / ECE"
      disabled={disabled}
      value={value}
      onChange={(e) => {
        onChange(e.target.value);
      }}
    />
  );
}

export interface LeaderFormState {
  fullName: string;
  enrollmentNumber: string;
  email: string;
  phone: string;
  college: string;
  branch: string;
  year: string;
}

export function buildLeaderFormState(
  user?: UserPublicDto | null,
  existingLeader?: {
    fullName?: string;
    enrollmentNumber?: string;
    email?: string;
    phone?: string;
    college?: string;
    branch?: string;
    year?: number;
  },
  allowedDepartments: string[] = [],
): LeaderFormState {
  const lockedDepartment =
    allowedDepartments.length === 1 ? (allowedDepartments[0] ?? "") : "";
  return {
    fullName: existingLeader?.fullName ?? user?.fullName ?? "",
    enrollmentNumber:
      existingLeader?.enrollmentNumber ?? user?.enrollmentNumber ?? "",
    email: existingLeader?.email ?? user?.email ?? "",
    phone: existingLeader?.phone ?? "",
    college: existingLeader?.college ?? "",
    branch: lockedDepartment || (existingLeader?.branch ?? user?.department ?? ""),
    year:
      existingLeader?.year != null
        ? String(existingLeader.year)
        : user?.yearOfStudy != null
          ? String(user.yearOfStudy)
          : "",
  };
}

export function toHackathonLeaderInput(
  state: LeaderFormState,
): HackathonLeaderInput {
  return {
    fullName: state.fullName.trim(),
    ...(state.enrollmentNumber.trim()
      ? { enrollmentNumber: state.enrollmentNumber.trim().toUpperCase() }
      : {}),
    ...(state.email.trim() ? { email: state.email.trim().toLowerCase() } : {}),
    phone: normalizeIndianMobilePhone(state.phone.trim()),
    ...(state.college.trim() ? { college: state.college.trim() } : {}),
    ...(state.branch.trim() ? { branch: state.branch.trim() } : {}),
    ...(state.year.trim() ? { year: Number(state.year) } : {}),
  };
}

export function isLeaderFormValid(
  state: LeaderFormState,
  eligibility: HackathonEligibility = "open",
  allowedDepartments: string[] = [],
): boolean {
  const digits = normalizeIndianMobilePhone(state.phone.trim());
  const requireEnrollment = isEnrollmentRequired(eligibility);
  const enrollmentOk = requireEnrollment
    ? state.enrollmentNumber.trim().length >= 3
    : state.enrollmentNumber.trim().length === 0 ||
      state.enrollmentNumber.trim().length >= 3;
  const effectiveBranch =
    allowedDepartments.length === 1 ? allowedDepartments[0] : state.branch;
  const deptOk =
    allowedDepartments.length === 0 ||
    isDepartmentAllowed(effectiveBranch, allowedDepartments);
  return (
    state.fullName.trim().length >= 2 &&
    enrollmentOk &&
    deptOk &&
    /^\d{10}$/.test(digits)
  );
}

export function HackathonLeaderSection({
  leader,
  onChange,
  profileUser,
  eligibility = "open",
  allowedDepartments = [],
  disabled = false,
}: {
  leader: LeaderFormState;
  onChange: (next: LeaderFormState) => void;
  profileUser?: UserPublicDto | null;
  eligibility?: HackathonEligibility;
  allowedDepartments?: string[] | undefined;
  disabled?: boolean;
}) {
  const requireEnrollment = isEnrollmentRequired(eligibility);
  const lockFullName = Boolean(profileUser?.fullName.trim());
  const lockEnrollment = Boolean(profileUser?.enrollmentNumber?.trim());

  const updateField = (field: keyof LeaderFormState, value: string) => {
    onChange({ ...leader, [field]: value });
  };

  return (
    <div className="space-y-3 rounded-md border border-line bg-surface p-3">
      <div>
        <p className="text-sm font-semibold text-ink-primary">
          Team Leader Details (You)
        </p>
        <p className="text-xs text-ink-secondary">
          Account identity fields are pre-filled and verified against your
          profile.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Input
          label="Full Name *"
          placeholder="Your full name"
          disabled={disabled || lockFullName}
          hint={lockFullName ? "From your account profile" : undefined}
          value={leader.fullName}
          onChange={(e) => {
            updateField("fullName", e.target.value);
          }}
        />
        <Input
          label={
            requireEnrollment
              ? "Enrollment Number *"
              : "Enrollment Number (optional)"
          }
          placeholder="e.g. 23BTCSE001"
          disabled={disabled || lockEnrollment}
          hint={
            lockEnrollment
              ? "From your account profile"
              : requireEnrollment
                ? "Required for this hackathon"
                : eligibility === "open"
                  ? "Optional for open hackathons"
                  : "Optional — enter if applicable"
          }
          value={leader.enrollmentNumber}
          onChange={(e) => {
            updateField("enrollmentNumber", e.target.value);
          }}
        />
        <Input
          label="Account Email"
          type="email"
          disabled
          hint="From your account profile"
          value={leader.email}
        />
        <Input
          label="10-Digit Mobile *"
          placeholder="9876543210"
          disabled={disabled}
          value={leader.phone}
          onChange={(e) => {
            updateField("phone", e.target.value);
          }}
        />
        <Input
          label="College / Organization (optional)"
          placeholder="College / Institute"
          disabled={disabled}
          value={leader.college}
          onChange={(e) => {
            updateField("college", e.target.value);
          }}
        />
        <div className="grid grid-cols-2 gap-2">
          <DepartmentBranchField
            value={leader.branch}
            onChange={(val) => {
              updateField("branch", val);
            }}
            eligibility={eligibility}
            allowedDepartments={allowedDepartments}
            disabled={disabled}
          />
          <Input
            label="Year (optional)"
            type="number"
            min={1}
            max={6}
            placeholder="1-6"
            disabled={disabled}
            value={leader.year}
            onChange={(e) => {
              updateField("year", e.target.value);
            }}
          />
        </div>
      </div>
    </div>
  );
}

export interface RosterFormRow {
  fullName: string;
  enrollmentNumber: string;
  email: string;
  phone: string;
  college: string;
  branch: string;
  year: string;
}

function emptyRosterRow(allowedDepartments: string[] = []): RosterFormRow {
  return {
    fullName: "",
    enrollmentNumber: "",
    email: "",
    phone: "",
    college: "",
    branch: allowedDepartments.length === 1 ? (allowedDepartments[0] ?? "") : "",
    year: "",
  };
}

export function toHackathonTeammateInputs(
  rows: RosterFormRow[],
): HackathonTeammateInput[] {
  return rows.map((r) => ({
    fullName: r.fullName.trim(),
    ...(r.enrollmentNumber.trim()
      ? { enrollmentNumber: r.enrollmentNumber.trim().toUpperCase() }
      : {}),
    email: r.email.trim().toLowerCase(),
    phone: normalizeIndianMobilePhone(r.phone.trim()),
    ...(r.college.trim() ? { college: r.college.trim() } : {}),
    ...(r.branch.trim() ? { branch: r.branch.trim() } : {}),
    ...(r.year.trim() ? { year: Number(r.year) } : {}),
  }));
}

export function isRosterRowsValid(
  rows: RosterFormRow[],
  eligibility: HackathonEligibility = "open",
  allowedDepartments: string[] = [],
): boolean {
  const requireEnrollment = isEnrollmentRequired(eligibility);
  return rows.every((r) => {
    const enrollmentOk = requireEnrollment
      ? r.enrollmentNumber.trim().length >= 3
      : r.enrollmentNumber.trim().length === 0 ||
        r.enrollmentNumber.trim().length >= 3;
    const effectiveBranch =
      allowedDepartments.length === 1 ? allowedDepartments[0] : r.branch;
    const deptOk =
      allowedDepartments.length === 0 ||
      isDepartmentAllowed(effectiveBranch, allowedDepartments);
    return (
      r.fullName.trim().length >= 2 &&
      enrollmentOk &&
      deptOk &&
      r.email.trim().includes("@") &&
      /^\d{10}$/.test(normalizeIndianMobilePhone(r.phone.trim()))
    );
  });
}

export function HackathonRosterEditor({
  rows,
  onChange,
  minTeamSize,
  maxTeamSize,
  eligibility = "open",
  allowedDepartments = [],
  disabled = false,
}: {
  rows: RosterFormRow[];
  onChange: (next: RosterFormRow[]) => void;
  minTeamSize: number;
  maxTeamSize: number;
  eligibility?: HackathonEligibility;
  allowedDepartments?: string[] | undefined;
  disabled?: boolean;
}) {
  const requireEnrollment = isEnrollmentRequired(eligibility);
  const maxTeammates = Math.max(0, maxTeamSize - 1);
  const totalSize = 1 + rows.length;

  const updateRow = (
    idx: number,
    field: keyof RosterFormRow,
    value: string,
  ) => {
    const next = rows.map((row, i) =>
      i === idx ? { ...row, [field]: value } : row,
    );
    onChange(next);
  };

  return (
    <div className="space-y-3 rounded-md border border-line bg-surface p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-ink-primary">
            Teammate Roster ({totalSize}/{maxTeamSize} members including you)
          </p>
          <p className="text-xs text-ink-secondary">
            Required team size: {minTeamSize}&ndash;{maxTeamSize} members. Only
            the team leader needs an account.
          </p>
        </div>
        {!disabled && rows.length < maxTeammates ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              onChange([...rows, emptyRosterRow(allowedDepartments)]);
            }}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Teammate
          </Button>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-ink-muted">
          No teammates added yet.{" "}
          {minTeamSize > 1
            ? `Add at least ${minTeamSize - 1} teammate${minTeamSize - 1 === 1 ? "" : "s"} before finalizing registration.`
            : "Solo participation is allowed for this hackathon."}
        </p>
      ) : (
        <div className="space-y-3">
          {rows.map((row, idx) => (
            <div
              key={idx}
              className="space-y-2 rounded border border-line bg-subtle p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-primary">
                  Teammate #{idx + 1}
                </span>
                {!disabled ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove teammate ${idx + 1}`}
                    onClick={() => {
                      onChange(rows.filter((_, i) => i !== idx));
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Remove
                  </Button>
                ) : null}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Input
                  label="Full Name *"
                  placeholder="Teammate full name"
                  disabled={disabled}
                  value={row.fullName}
                  onChange={(e) => {
                    updateRow(idx, "fullName", e.target.value);
                  }}
                />
                <Input
                  label={
                    requireEnrollment
                      ? "Enrollment Number *"
                      : "Enrollment Number (optional)"
                  }
                  placeholder="e.g. 23BTCSE001"
                  hint={
                    requireEnrollment
                      ? "Required for this hackathon"
                      : eligibility === "open"
                        ? "Optional for open hackathons"
                        : "Optional — enter if applicable"
                  }
                  disabled={disabled}
                  value={row.enrollmentNumber}
                  onChange={(e) => {
                    updateRow(idx, "enrollmentNumber", e.target.value);
                  }}
                />
                <Input
                  label="Email *"
                  type="email"
                  placeholder="teammate@example.com"
                  disabled={disabled}
                  value={row.email}
                  onChange={(e) => {
                    updateRow(idx, "email", e.target.value);
                  }}
                />
                <Input
                  label="10-Digit Mobile *"
                  placeholder="9876543210"
                  disabled={disabled}
                  value={row.phone}
                  onChange={(e) => {
                    updateRow(idx, "phone", e.target.value);
                  }}
                />
                <Input
                  label="College / Organization (optional)"
                  placeholder="College / Institute"
                  disabled={disabled}
                  value={row.college}
                  onChange={(e) => {
                    updateRow(idx, "college", e.target.value);
                  }}
                />
                <div className="grid grid-cols-2 gap-2">
                  <DepartmentBranchField
                    value={row.branch}
                    onChange={(val) => {
                      updateRow(idx, "branch", val);
                    }}
                    eligibility={eligibility}
                    allowedDepartments={allowedDepartments}
                    disabled={disabled}
                  />
                  <Input
                    label="Year (optional)"
                    type="number"
                    min={1}
                    max={6}
                    placeholder="1-6"
                    disabled={disabled}
                    value={row.year}
                    onChange={(e) => {
                      updateRow(idx, "year", e.target.value);
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
