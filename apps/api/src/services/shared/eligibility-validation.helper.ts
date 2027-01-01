import {
  formatCollegeRestrictionError,
  formatDepartmentRestrictionError,
  getEligibilityRequirements,
  normalizeIdentifier,
  normalizeIndianMobilePhone,
  normalizeTextValue,
  resolveAllowedCollege,
  resolveAllowedDepartment,
} from "@iot-club/shared";
import { badRequest } from "../../lib/errors.js";

export interface EligibilityConfigInput {
  eligibility?: string | null | undefined;
  allowedColleges?: string[] | null | undefined;
  allowedDepartments?: string[] | null | undefined;
}

export interface RawMemberFields {
  fullName?: string | undefined;
  email?: string | undefined;
  phone?: string | undefined;
  enrollmentNumber?: string | undefined;
  college?: string | undefined;
  department?: string | undefined;
  branch?: string | undefined;
  year?: number | undefined;
}

export interface NormalizedMemberFields {
  fullName?: string;
  email?: string;
  phone?: string;
  enrollmentNumber?: string;
  college?: string;
  department?: string;
  branch?: string;
  year?: number;
}

/**
 * Validates a participant or team member against the event/hackathon eligibility
 * matrix and admin-configured College/Department defaults, returning normalized
 * lowercase/canonical values for storage.
 */
export function validateAndNormalizeMember(params: {
  config: EligibilityConfigInput;
  member: RawMemberFields;
  memberLabel?: string | undefined;
  strict: boolean;
}): NormalizedMemberFields {
  const { config, member, memberLabel, strict } = params;
  const prefix = memberLabel ? `${memberLabel}: ` : "";
  const allowedColleges = config.allowedColleges ?? [];
  const allowedDepartments = config.allowedDepartments ?? [];
  const req = getEligibilityRequirements(
    config.eligibility,
    allowedColleges,
    allowedDepartments,
  );

  // Auto-fill single defaults only when input is blank; never silently overwrite an explicit invalid value
  const effectiveCollegeInput =
    member.college?.trim() ||
    (allowedColleges.length === 1 ? allowedColleges[0] : undefined);
  const effectiveDepartmentInput =
    member.department?.trim() ||
    (allowedDepartments.length === 1 ? allowedDepartments[0] : undefined);

  let resolvedCollege = effectiveCollegeInput;
  if (allowedColleges.length > 0 && (effectiveCollegeInput || (strict && req.collegeRequired))) {
    const matched = resolveAllowedCollege(effectiveCollegeInput, allowedColleges);
    if (!matched) {
      throw badRequest(
        formatCollegeRestrictionError(allowedColleges, memberLabel),
      );
    }
    resolvedCollege = matched;
  }

  let resolvedDepartment = effectiveDepartmentInput;
  if (
    allowedDepartments.length > 0 &&
    (effectiveDepartmentInput || (strict && req.departmentRequired))
  ) {
    const matched = resolveAllowedDepartment(
      effectiveDepartmentInput,
      allowedDepartments,
    );
    if (!matched) {
      throw badRequest(
        formatDepartmentRestrictionError(allowedDepartments, memberLabel),
      );
    }
    resolvedDepartment = matched;
  }

  const enrollmentNumber = normalizeIdentifier(member.enrollmentNumber);
  const phone = member.phone?.trim()
    ? normalizeIndianMobilePhone(member.phone.trim())
    : undefined;
  const branch = normalizeTextValue(member.branch);
  const college = normalizeTextValue(resolvedCollege);
  const department = normalizeTextValue(resolvedDepartment);
  const fullName = normalizeTextValue(member.fullName);
  const email = normalizeTextValue(member.email);

  if (strict) {
    if (req.enrollmentNumberRequired && !enrollmentNumber) {
      throw badRequest(`${prefix}Enrollment Number is required.`);
    }
    if (req.collegeRequired && !college) {
      throw badRequest(`${prefix}College is required.`);
    }
    if (req.departmentRequired && !department) {
      throw badRequest(`${prefix}Department is required.`);
    }
    if (req.branchRequired && !branch) {
      throw badRequest(`${prefix}Branch is required.`);
    }
    if (
      req.yearRequired &&
      (member.year == null || Number.isNaN(member.year) || member.year < 1 || member.year > 6)
    ) {
      throw badRequest(`${prefix}Year is required.`);
    }
  }

  return {
    ...(fullName ? { fullName } : {}),
    ...(email ? { email } : {}),
    ...(phone ? { phone } : {}),
    ...(enrollmentNumber ? { enrollmentNumber } : {}),
    ...(college ? { college } : {}),
    ...(department ? { department } : {}),
    ...(branch ? { branch } : {}),
    ...(member.year != null && !Number.isNaN(member.year) ? { year: member.year } : {}),
  };
}
