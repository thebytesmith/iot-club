import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import {
  getEligibilityRequirements,
  isCollegeAllowed,
  isDepartmentAllowed,
  normalizeIndianMobilePhone,
  UPI_REFERENCE_REGEX,
  type HackathonEligibility,
  type HackathonLeaderInput,
  type HackathonTeammateInput,
  type UserPublicDto,
} from "@iot-club/shared";
import {
  Button,
  Input,
  Select,
  StatusBadge,
} from "../../../components/ui/Primitives";

function DefaultOrTextField({
  label,
  placeholder,
  selectPlaceholder,
  value,
  onChange,
  allowedValues = [],
  required,
  disabled = false,
  hideWhenLocked = false,
}: {
  label: string;
  placeholder: string;
  selectPlaceholder: string;
  value: string;
  onChange: (value: string) => void;
  allowedValues?: string[] | undefined;
  required: boolean;
  disabled?: boolean;
  hideWhenLocked?: boolean;
}) {
  const fullLabel = `${label} ${required ? "*" : "(optional)"}`;
  if (allowedValues.length === 1) {
    if (hideWhenLocked) return null;
    return (
      <Input
        label={`${label} *`}
        value={allowedValues[0] ?? ""}
        readOnly
        disabled
        hint="Auto-filled for this event"
      />
    );
  }
  if (allowedValues.length > 1) {
    return (
      <Select
        label={fullLabel}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          onChange(e.target.value);
        }}
      >
        <option value="">{selectPlaceholder}</option>
        {allowedValues.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </Select>
    );
  }
  return (
    <Input
      label={fullLabel}
      placeholder={placeholder}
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
  department: string;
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
    department?: string;
    branch?: string;
    year?: number;
  },
  allowedDepartments: string[] = [],
  allowedColleges: string[] = [],
): LeaderFormState {
  const lockedCollege =
    allowedColleges.length === 1 ? (allowedColleges[0] ?? "") : "";
  const lockedDepartment =
    allowedDepartments.length === 1 ? (allowedDepartments[0] ?? "") : "";

  return {
    fullName: existingLeader?.fullName ?? user?.fullName ?? "",
    enrollmentNumber:
      existingLeader?.enrollmentNumber ?? user?.enrollmentNumber ?? "",
    email: existingLeader?.email ?? user?.email ?? "",
    phone: existingLeader?.phone ?? "",
    college: lockedCollege || (existingLeader?.college ?? ""),
    department:
      lockedDepartment ||
      (existingLeader?.department ??
        (allowedDepartments.length === 0 ? (user?.department ?? "") : "")),
    branch: existingLeader?.branch ?? "",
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
  allowedColleges: string[] = [],
  allowedDepartments: string[] = [],
): HackathonLeaderInput {
  const college =
    allowedColleges.length === 1
      ? (allowedColleges[0] ?? "").trim()
      : state.college.trim();
  const department =
    allowedDepartments.length === 1
      ? (allowedDepartments[0] ?? "").trim()
      : state.department.trim();

  return {
    fullName: state.fullName.trim(),
    ...(state.enrollmentNumber.trim()
      ? { enrollmentNumber: state.enrollmentNumber.trim().toUpperCase() }
      : {}),
    ...(state.email.trim() ? { email: state.email.trim().toLowerCase() } : {}),
    phone: normalizeIndianMobilePhone(state.phone.trim()),
    ...(college ? { college } : {}),
    ...(department ? { department } : {}),
    ...(state.branch.trim() ? { branch: state.branch.trim() } : {}),
    ...(state.year.trim() ? { year: Number(state.year) } : {}),
  };
}

export function isLeaderFormValid(
  state: LeaderFormState,
  eligibility: HackathonEligibility = "open",
  allowedDepartments: string[] = [],
  allowedColleges: string[] = [],
  strict = true,
): boolean {
  const digits = normalizeIndianMobilePhone(state.phone.trim());
  const baseValid = state.fullName.trim().length >= 2 && /^\d{10}$/.test(digits);
  if (!strict) {
    return baseValid;
  }

  const req = getEligibilityRequirements(
    eligibility,
    allowedColleges,
    allowedDepartments,
  );
  const enrollmentOk = req.enrollmentNumberRequired
    ? state.enrollmentNumber.trim().length >= 3
    : state.enrollmentNumber.trim().length === 0 ||
      state.enrollmentNumber.trim().length >= 3;
  const effectiveCollege =
    allowedColleges.length === 1 ? allowedColleges[0] : state.college;
  const collegeOk = req.collegeRequired
    ? Boolean(effectiveCollege?.trim()) &&
      isCollegeAllowed(effectiveCollege, allowedColleges)
    : !effectiveCollege?.trim() ||
      isCollegeAllowed(effectiveCollege, allowedColleges);

  const effectiveDepartment =
    allowedDepartments.length === 1 ? allowedDepartments[0] : state.department;
  const deptOk = req.departmentRequired
    ? Boolean(effectiveDepartment?.trim()) &&
      isDepartmentAllowed(effectiveDepartment, allowedDepartments)
    : !effectiveDepartment?.trim() ||
      isDepartmentAllowed(effectiveDepartment, allowedDepartments);

  const branchOk = !req.branchRequired || state.branch.trim().length > 0;
  const yearNum = Number(state.year);
  const yearOk =
    !req.yearRequired ||
    (state.year.trim().length > 0 &&
      Number.isInteger(yearNum) &&
      yearNum >= 1 &&
      yearNum <= 6);

  return (
    baseValid &&
    enrollmentOk &&
    collegeOk &&
    deptOk &&
    branchOk &&
    yearOk
  );
}

export function HackathonLeaderSection({
  leader,
  onChange,
  profileUser,
  mode = "self",
  eligibility = "open",
  allowedColleges = [],
  allowedDepartments = [],
  disabled = false,
}: {
  leader: LeaderFormState;
  onChange: (next: LeaderFormState) => void;
  profileUser?: UserPublicDto | null;
  mode?: "self" | "admin";
  eligibility?: HackathonEligibility;
  allowedColleges?: string[] | undefined;
  allowedDepartments?: string[] | undefined;
  disabled?: boolean;
}) {
  const req = getEligibilityRequirements(
    eligibility,
    allowedColleges,
    allowedDepartments,
  );
  const lockFullName = Boolean(profileUser?.fullName.trim());
  const lockEnrollment = Boolean(profileUser?.enrollmentNumber?.trim());
  const lockEmail = Boolean(leader.email.trim());
  const lockCollege = allowedColleges.length === 1;
  const lockDepartment = allowedDepartments.length === 1;

  const updateField = (field: keyof LeaderFormState, value: string) => {
    onChange({ ...leader, [field]: value });
  };

  const verifiedItems: Array<{ label: string; value: string }> = [];
  if (lockFullName) verifiedItems.push({ label: "Full Name", value: leader.fullName });
  if (lockEnrollment) {
    verifiedItems.push({
      label: "Enrollment No.",
      value: leader.enrollmentNumber,
    });
  }
  if (lockEmail) verifiedItems.push({ label: "Account Email", value: leader.email });
  if (lockCollege) {
    verifiedItems.push({ label: "College", value: allowedColleges[0] ?? "" });
  }
  if (lockDepartment) {
    verifiedItems.push({
      label: "Department",
      value: allowedDepartments[0] ?? "",
    });
  }

  return (
    <div className="mt-8 space-y-3">
      <div>
        <p className="text-base font-bold tracking-tight text-ink-primary">
          Team Leader
        </p>
        {mode === "admin" ? (
          <p className="text-xs text-ink-secondary">
            Synced from the team leader&apos;s account.
          </p>
        ) : (
          <p className="text-xs text-ink-secondary">
            Synced from your profile · Update in{" "}
            <a
              href="/dashboard/profile"
              className="underline underline-offset-2 hover:text-ink-primary"
            >
              Profile
            </a>{" "}
            if anything looks wrong.
          </p>
        )}
      </div>

      {verifiedItems.length > 0 ? (
        <dl className="grid grid-cols-1 gap-x-4 gap-y-3 rounded-lg border border-line/70 bg-subtle/50 px-3.5 py-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
          {verifiedItems.map((item) => (
            <div key={item.label} className="min-w-0">
              <dt className="text-[11px] font-medium text-ink-muted">
                {item.label}
              </dt>
              <dd className="truncate font-medium text-ink-primary tabular-nums">
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {!lockFullName || !lockEnrollment || !lockEmail || !lockCollege || !lockDepartment ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {!lockFullName ? (
            <Input
              label="Full Name *"
              placeholder="Your full name"
              disabled={disabled}
              value={leader.fullName}
              onChange={(e) => {
                updateField("fullName", e.target.value);
              }}
            />
          ) : null}
          {!lockEnrollment ? (
            <Input
              label={
                req.enrollmentNumberRequired
                  ? "Enrollment No. *"
                  : "Enrollment No."
              }
              placeholder="e.g. 23BTCSE001"
              disabled={disabled}
              value={leader.enrollmentNumber}
              onChange={(e) => {
                updateField("enrollmentNumber", e.target.value);
              }}
            />
          ) : null}
          {!lockEmail ? (
            <Input
              label="Account Email"
              type="email"
              disabled={disabled}
              value={leader.email}
              onChange={(e) => {
                updateField("email", e.target.value);
              }}
            />
          ) : null}
          {!lockCollege ? (
            <DefaultOrTextField
              label="College"
              placeholder="College / Institute"
              selectPlaceholder="Select college..."
              value={leader.college}
              onChange={(val) => {
                updateField("college", val);
              }}
              allowedValues={allowedColleges}
              required={req.collegeRequired}
              disabled={disabled}
            />
          ) : null}
          {!lockDepartment ? (
            <DefaultOrTextField
              label="Department"
              placeholder="e.g. School of Instrumentation"
              selectPlaceholder="Select department..."
              value={leader.department}
              onChange={(val) => {
                updateField("department", val);
              }}
              allowedValues={allowedDepartments}
              required={req.departmentRequired}
              disabled={disabled}
            />
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-[2fr_2fr_1fr]">
        <Input
          label="Mobile *"
          placeholder="9876543210"
          disabled={disabled}
          value={leader.phone}
          onChange={(e) => {
            updateField("phone", e.target.value);
          }}
        />
        <Input
          label={req.branchRequired ? "Branch *" : "Branch (Optional)"}
          placeholder="e.g., CSE, ECE, IoT"
          disabled={disabled}
          value={leader.branch}
          onChange={(e) => {
            updateField("branch", e.target.value);
          }}
        />
        <Select
          label={req.yearRequired ? "Year *" : "Year"}
          disabled={disabled}
          value={leader.year}
          onChange={(e) => {
            updateField("year", e.target.value);
          }}
        >
          <option value="">Select...</option>
          {[1, 2, 3, 4, 5, 6].map((y) => (
            <option key={y} value={String(y)}>
              {y}
            </option>
          ))}
        </Select>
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
  department: string;
  branch: string;
  year: string;
}

export function emptyRosterRow(
  allowedDepartments: string[] = [],
  allowedColleges: string[] = [],
): RosterFormRow {
  return {
    fullName: "",
    enrollmentNumber: "",
    email: "",
    phone: "",
    college: allowedColleges.length === 1 ? (allowedColleges[0] ?? "") : "",
    department:
      allowedDepartments.length === 1 ? (allowedDepartments[0] ?? "") : "",
    branch: "",
    year: "",
  };
}

export function toHackathonTeammateInputs(
  rows: RosterFormRow[],
  allowedColleges: string[] = [],
  allowedDepartments: string[] = [],
): HackathonTeammateInput[] {
  return rows.map((r) => {
    const college =
      allowedColleges.length === 1
        ? (allowedColleges[0] ?? "").trim()
        : r.college.trim();
    const department =
      allowedDepartments.length === 1
        ? (allowedDepartments[0] ?? "").trim()
        : r.department.trim();

    return {
      fullName: r.fullName.trim(),
      ...(r.enrollmentNumber.trim()
        ? { enrollmentNumber: r.enrollmentNumber.trim().toUpperCase() }
        : {}),
      email: r.email.trim().toLowerCase(),
      phone: normalizeIndianMobilePhone(r.phone.trim()),
      ...(college ? { college } : {}),
      ...(department ? { department } : {}),
      ...(r.branch.trim() ? { branch: r.branch.trim() } : {}),
      ...(r.year.trim() ? { year: Number(r.year) } : {}),
    };
  });
}

export function isRosterRowsValid(
  rows: RosterFormRow[],
  eligibility: HackathonEligibility = "open",
  allowedDepartments: string[] = [],
  allowedColleges: string[] = [],
  strict = true,
): boolean {
  const req = getEligibilityRequirements(
    eligibility,
    allowedColleges,
    allowedDepartments,
  );
  return rows.every((r) => {
    const baseValid =
      r.fullName.trim().length >= 2 &&
      r.email.trim().includes("@") &&
      /^\d{10}$/.test(normalizeIndianMobilePhone(r.phone.trim()));
    if (!strict) {
      return baseValid;
    }

    const enrollmentOk = req.enrollmentNumberRequired
      ? r.enrollmentNumber.trim().length >= 3
      : r.enrollmentNumber.trim().length === 0 ||
        r.enrollmentNumber.trim().length >= 3;

    const effectiveCollege =
      allowedColleges.length === 1 ? allowedColleges[0] : r.college;
    const collegeOk = req.collegeRequired
      ? Boolean(effectiveCollege?.trim()) &&
        isCollegeAllowed(effectiveCollege, allowedColleges)
      : !effectiveCollege?.trim() ||
        isCollegeAllowed(effectiveCollege, allowedColleges);

    const effectiveDepartment =
      allowedDepartments.length === 1 ? allowedDepartments[0] : r.department;
    const deptOk = req.departmentRequired
      ? Boolean(effectiveDepartment?.trim()) &&
        isDepartmentAllowed(effectiveDepartment, allowedDepartments)
      : !effectiveDepartment?.trim() ||
        isDepartmentAllowed(effectiveDepartment, allowedDepartments);

    const branchOk = !req.branchRequired || r.branch.trim().length > 0;
    const yearNum = Number(r.year);
    const yearOk =
      !req.yearRequired ||
      (r.year.trim().length > 0 &&
        Number.isInteger(yearNum) &&
        yearNum >= 1 &&
        yearNum <= 6);

    return (
      baseValid &&
      enrollmentOk &&
      collegeOk &&
      deptOk &&
      branchOk &&
      yearOk
    );
  });
}

export function getHackathonFinalizationBlockers(params: {
  teamName: string;
  track: string;
  minTeamSize: number;
  maxTeamSize: number;
  eligibility: HackathonEligibility;
  allowedColleges?: string[] | undefined;
  allowedDepartments?: string[] | undefined;
  leader: LeaderFormState;
  rows: RosterFormRow[];
  needsEligibilityConfirm: boolean;
  eligibilityConfirmed: boolean;
  requiresPayment: boolean;
  nonRefundableAccepted: boolean;
  utrNumber: string;
  hasScreenshot: boolean;
}): string[] {
  const {
    teamName,
    track,
    minTeamSize,
    maxTeamSize,
    eligibility,
    allowedColleges = [],
    allowedDepartments = [],
    leader,
    rows,
    needsEligibilityConfirm,
    eligibilityConfirmed,
    requiresPayment,
    nonRefundableAccepted,
    utrNumber,
    hasScreenshot,
  } = params;

  const blockers: string[] = [];
  if (teamName.trim().length < 2) {
    blockers.push("Team Name is required (min 2 characters).");
  }
  if (!track.trim()) {
    blockers.push("Select a Track.");
  }

  const totalMembers = 1 + rows.length;
  if (totalMembers < minTeamSize) {
    const needed = minTeamSize - totalMembers;
    blockers.push(`Add ${needed} more member${needed === 1 ? "" : "s"} (min ${minTeamSize}).`);
  }
  if (totalMembers > maxTeamSize) {
    blockers.push(`Remove ${totalMembers - maxTeamSize} member(s) (max ${maxTeamSize}).`);
  }

  const req = getEligibilityRequirements(
    eligibility,
    allowedColleges,
    allowedDepartments,
  );

  const checkMember = (
    label: string,
    m: {
      fullName: string;
      email: string;
      phone: string;
      enrollmentNumber: string;
      college: string;
      department: string;
      branch: string;
      year: string;
    },
  ) => {
    if (m.fullName.trim().length < 2) {
      blockers.push(`${label}: Full Name required.`);
    }
    if (!m.email.trim().includes("@")) {
      blockers.push(`${label}: Valid Email required.`);
    }
    if (!/^\d{10}$/.test(normalizeIndianMobilePhone(m.phone.trim()))) {
      blockers.push(`${label}: 10-Digit Mobile required.`);
    }
    if (req.enrollmentNumberRequired && m.enrollmentNumber.trim().length < 3) {
      blockers.push(`${label}: Enrollment Number required.`);
    }
    const effectiveCollege =
      allowedColleges.length === 1 ? (allowedColleges[0] ?? "") : m.college;
    if (req.collegeRequired && !effectiveCollege.trim()) {
      blockers.push(`${label}: College required.`);
    } else if (
      allowedColleges.length > 0 &&
      effectiveCollege.trim() &&
      !isCollegeAllowed(effectiveCollege, allowedColleges)
    ) {
      blockers.push(`${label}: College must be ${allowedColleges.join("; ")}.`);
    }

    const effectiveDept =
      allowedDepartments.length === 1
        ? (allowedDepartments[0] ?? "")
        : m.department;
    if (req.departmentRequired && !effectiveDept.trim()) {
      blockers.push(`${label}: Department required.`);
    } else if (
      allowedDepartments.length > 0 &&
      effectiveDept.trim() &&
      !isDepartmentAllowed(effectiveDept, allowedDepartments)
    ) {
      blockers.push(
        `${label}: Department must be ${allowedDepartments.join("; ")}.`,
      );
    }

    if (req.branchRequired && !m.branch.trim()) {
      blockers.push(`${label}: Branch required.`);
    }
    const y = Number(m.year);
    if (
      req.yearRequired &&
      (!m.year.trim() || !Number.isInteger(y) || y < 1 || y > 6)
    ) {
      blockers.push(`${label}: Year (1–6) required.`);
    }
  };

  checkMember("Team Leader", leader);

  const seenEmails = new Set<string>(
    leader.email.trim() ? [leader.email.trim().toLowerCase()] : [],
  );
  const leaderPhone = normalizeIndianMobilePhone(leader.phone.trim());
  const seenPhones = new Set<string>(
    /^\d{10}$/.test(leaderPhone) ? [leaderPhone] : [],
  );
  const leaderEnroll = leader.enrollmentNumber.trim().toUpperCase();
  const seenEnrollments = new Set<string>(leaderEnroll ? [leaderEnroll] : []);

  rows.forEach((row, idx) => {
    const label = `Teammate #${idx + 1}`;
    checkMember(label, row);

    const email = row.email.trim().toLowerCase();
    if (email) {
      if (seenEmails.has(email)) {
        blockers.push(`${label}: Duplicate email.`);
      } else {
        seenEmails.add(email);
      }
    }

    const phone = normalizeIndianMobilePhone(row.phone.trim());
    if (/^\d{10}$/.test(phone)) {
      if (seenPhones.has(phone)) {
        blockers.push(`${label}: Duplicate mobile number.`);
      } else {
        seenPhones.add(phone);
      }
    }

    const enroll = row.enrollmentNumber.trim().toUpperCase();
    if (enroll) {
      if (seenEnrollments.has(enroll)) {
        blockers.push(`${label}: Duplicate enrollment number.`);
      } else {
        seenEnrollments.add(enroll);
      }
    }
  });

  if (needsEligibilityConfirm && !eligibilityConfirmed) {
    blockers.push("Tick the eligibility confirmation checkbox.");
  }

  if (requiresPayment) {
    if (!nonRefundableAccepted) {
      blockers.push("Acknowledge the non-refundable registration policy.");
    }
    if (!UPI_REFERENCE_REGEX.test(utrNumber.trim())) {
      blockers.push("Enter a valid 12-digit UPI Reference Number.");
    }
    if (!hasScreenshot) {
      blockers.push("Upload payment screenshot.");
    }
  }

  return blockers;
}

export function HackathonRosterEditor({
  rows,
  onChange,
  minTeamSize,
  maxTeamSize,
  eligibility = "open",
  allowedColleges = [],
  allowedDepartments = [],
  disabled = false,
}: {
  rows: RosterFormRow[];
  onChange: (next: RosterFormRow[]) => void;
  minTeamSize: number;
  maxTeamSize: number;
  eligibility?: HackathonEligibility;
  allowedColleges?: string[] | undefined;
  allowedDepartments?: string[] | undefined;
  disabled?: boolean;
}) {
  const req = getEligibilityRequirements(
    eligibility,
    allowedColleges,
    allowedDepartments,
  );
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

  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  useEffect(() => {
    if (expandedIndex !== null && expandedIndex >= rows.length) {
      setExpandedIndex(rows.length > 0 ? rows.length - 1 : null);
    }
  }, [rows.length, expandedIndex]);

  const isRowComplete = (row: RosterFormRow): boolean => {
    if (row.fullName.trim().length < 2) return false;
    if (!row.email.trim().includes("@")) return false;
    if (!/^\d{10}$/.test(normalizeIndianMobilePhone(row.phone.trim()))) {
      return false;
    }
    if (req.enrollmentNumberRequired && row.enrollmentNumber.trim().length < 3) {
      return false;
    }
    const effectiveCollege =
      allowedColleges.length === 1 ? (allowedColleges[0] ?? "") : row.college;
    if (req.collegeRequired && !effectiveCollege.trim()) return false;
    const effectiveDept =
      allowedDepartments.length === 1
        ? (allowedDepartments[0] ?? "")
        : row.department;
    if (req.departmentRequired && !effectiveDept.trim()) return false;
    if (req.branchRequired && !row.branch.trim()) return false;
    const y = Number(row.year);
    if (
      req.yearRequired &&
      (!row.year.trim() || !Number.isInteger(y) || y < 1 || y > 6)
    ) {
      return false;
    }
    return true;
  };

  return (
    <div className="mt-8 space-y-3">
      <div>
        <p className="text-base font-bold tracking-tight text-ink-primary">
          Team Members ({totalSize}/{maxTeamSize})
        </p>
        <p className="text-xs text-ink-secondary">
          {minTeamSize}&ndash;{maxTeamSize} members including leader · Only the
          leader needs an account.
        </p>
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-ink-muted">
          No teammates added yet.{" "}
          {minTeamSize > 1
            ? `Add at least ${minTeamSize - 1} teammate${minTeamSize - 1 === 1 ? "" : "s"} before finalizing registration.`
            : "Solo participation is allowed for this hackathon."}
        </p>
      ) : (
        <div className="divide-y divide-line overflow-hidden rounded-lg border border-line">
          {rows.map((row, idx) => {
            const isExpanded = expandedIndex === idx;
            const complete = isRowComplete(row);
            const metaParts = [
              `#${idx + 1}`,
              row.enrollmentNumber.trim() || null,
              row.year.trim() ? `Year ${row.year.trim()}` : null,
            ].filter(Boolean);

            return (
              <div key={idx} className="bg-surface">
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                  <div className="flex min-w-0 flex-wrap items-baseline gap-2 text-xs">
                    <span className="font-semibold text-ink-primary">
                      {row.fullName.trim() || `Teammate #${idx + 1}`}
                    </span>
                    <span className="text-ink-muted tabular-nums">
                      {metaParts.join(" · ")}
                    </span>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                      <StatusBadge tone={complete ? "success" : "warning"}>
                        {complete ? "Complete" : "Missing info"}
                      </StatusBadge>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setExpandedIndex(isExpanded ? null : idx);
                        }}
                      >
                        {isExpanded ? (
                          <>
                            Collapse
                            <ChevronUp
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </>
                        ) : (
                          <>
                            Edit
                            <ChevronDown
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </>
                        )}
                      </Button>
                    </div>
                    {!disabled ? (
                      <button
                        type="button"
                        aria-label={`Remove teammate ${idx + 1}`}
                        onClick={() => {
                          onChange(rows.filter((_, i) => i !== idx));
                          if (expandedIndex === idx) {
                            setExpandedIndex(null);
                          } else if (
                            expandedIndex !== null &&
                            expandedIndex > idx
                          ) {
                            setExpandedIndex(expandedIndex - 1);
                          }
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted transition-colors hover:text-rose-700 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    ) : null}
                  </div>
                </div>

                {isExpanded ? (
                  <div className="grid grid-cols-1 gap-2 border-t border-line bg-subtle/40 p-3 sm:grid-cols-2">
                    <Input
                      label="Name *"
                      placeholder="Teammate full name"
                      disabled={disabled}
                      value={row.fullName}
                      onChange={(e) => {
                        updateRow(idx, "fullName", e.target.value);
                      }}
                    />
                    <Input
                      label={
                        req.enrollmentNumberRequired
                          ? "Enrollment No. *"
                          : "Enrollment No."
                      }
                      placeholder="e.g. 23BTCSE001"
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
                      label="Mobile *"
                      placeholder="9876543210"
                      disabled={disabled}
                      value={row.phone}
                      onChange={(e) => {
                        updateRow(idx, "phone", e.target.value);
                      }}
                    />
                    <DefaultOrTextField
                      label="College"
                      placeholder="College / Institute"
                      selectPlaceholder="Select college..."
                      value={row.college}
                      onChange={(val) => {
                        updateRow(idx, "college", val);
                      }}
                      allowedValues={allowedColleges}
                      required={req.collegeRequired}
                      disabled={disabled}
                      hideWhenLocked
                    />
                    <DefaultOrTextField
                      label="Department"
                      placeholder="e.g. School of Instrumentation"
                      selectPlaceholder="Select department..."
                      value={row.department}
                      onChange={(val) => {
                        updateRow(idx, "department", val);
                      }}
                      allowedValues={allowedDepartments}
                      required={req.departmentRequired}
                      disabled={disabled}
                      hideWhenLocked
                    />
                    <Input
                      label={req.branchRequired ? "Branch *" : "Branch (Optional)"}
                      placeholder="e.g., CSE, ECE, IoT"
                      disabled={disabled}
                      value={row.branch}
                      onChange={(e) => {
                        updateRow(idx, "branch", e.target.value);
                      }}
                    />
                    <Input
                      label={req.yearRequired ? "Year *" : "Year (optional)"}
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
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {!disabled && rows.length < maxTeammates ? (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => {
            const nextIndex = rows.length;
            onChange([
              ...rows,
              emptyRosterRow(allowedDepartments, allowedColleges),
            ]);
            setExpandedIndex(nextIndex);
          }}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add Teammate
        </Button>
      ) : null}
    </div>
  );
}
