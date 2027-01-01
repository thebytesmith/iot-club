import { describe, expect, it } from "vitest";
import {
  createHackathonSchema,
  formatDisplayText,
  getEligibilityRequirements,
  isEnrollmentRequired,
  normalizeIdentifier,
  normalizeTextValue,
  parseAllowedDefaultsInput,
} from "./index.js";

describe("Eligibility Matrix, Normalization & Admin Save Guards", () => {
  it("enforces enrollmentNumber strictly on department_only, college_only, and members_only, and optional on open", () => {
    expect(isEnrollmentRequired("department_only")).toBe(true);
    expect(isEnrollmentRequired("college_only")).toBe(true);
    expect(isEnrollmentRequired("members_only")).toBe(true);
    expect(isEnrollmentRequired("club_only")).toBe(true);
    expect(isEnrollmentRequired("open")).toBe(false);

    const deptReq = getEligibilityRequirements(
      "department_only",
      ["DAVV"],
      ["School of Instrumentation (SOI)"],
    );
    expect(deptReq.enrollmentNumberRequired).toBe(true);
    expect(deptReq.collegeRequired).toBe(true);
    expect(deptReq.departmentRequired).toBe(true);
    expect(deptReq.branchRequired).toBe(false);
    expect(deptReq.yearRequired).toBe(true);
    expect(deptReq.collegeMode).toBe("locked");
    expect(deptReq.departmentMode).toBe("locked");

    const collegeReq = getEligibilityRequirements(
      "college_only",
      ["DAVV", "IET DAVV"],
      [],
    );
    expect(collegeReq.branchRequired).toBe(true);
    expect(collegeReq.collegeMode).toBe("select");
    expect(collegeReq.departmentMode).toBe("text");
  });

  it("normalizes text to lowercase and formats display Title Case while preserving acronyms and canonical defaults", () => {
    expect(normalizeTextValue("  Nakul   Sharma ")).toBe("nakul sharma");
    expect(normalizeIdentifier(" 23btsoi001 ")).toBe("23BTSOI001");

    expect(formatDisplayText("nakul sharma")).toBe("Nakul Sharma");
    expect(formatDisplayText("davv", ["DAVV"])).toBe("DAVV");
    expect(
      formatDisplayText("school of instrumentation (soi)", [
        "School of Instrumentation (SOI)",
      ]),
    ).toBe("School of Instrumentation (SOI)");
    expect(formatDisplayText("iot and embedded systems")).toBe(
      "IoT and Embedded Systems",
    );
    expect(formatDisplayText("school of instrumentation by davv")).toBe(
      "School of Instrumentation by DAVV",
    );
  });

  it("parses newline/semicolon defaults without splitting commas inside a name", () => {
    expect(
      parseAllowedDefaultsInput(
        "School of Instrumentation, DAVV; Computer Science\nElectronics",
      ),
    ).toEqual([
      "School of Instrumentation, DAVV",
      "Computer Science",
      "Electronics",
    ]);
  });

  it("enforces admin save guards on createHackathonSchema", () => {
    const base = {
      title: "Hack The Things",
      description: "A hardware and IoT hackathon for students.",
      venue: "SOI Auditorium",
      startsAt: new Date("2027-02-10T09:00:00Z"),
      endsAt: new Date("2027-02-11T18:00:00Z"),
      registrationOpensAt: new Date("2027-02-01T09:00:00Z"),
      registrationClosesAt: new Date("2027-02-09T18:00:00Z"),
      submissionDeadline: new Date("2027-02-11T16:00:00Z"),
      minTeamSize: 2,
      maxTeamSize: 4,
      rubric: [{ key: "tech", label: "Tech", maxScore: 10, weight: 1 }],
    };

    const missingDeptAndCollege = createHackathonSchema.safeParse({
      ...base,
      eligibility: "department_only",
    });
    expect(missingDeptAndCollege.success).toBe(false);

    const missingCollegeForCollegeOnly = createHackathonSchema.safeParse({
      ...base,
      eligibility: "college_only",
    });
    expect(missingCollegeForCollegeOnly.success).toBe(false);

    const validDeptOnly = createHackathonSchema.safeParse({
      ...base,
      eligibility: "department_only",
      allowedColleges: ["DAVV"],
      allowedDepartments: ["School of Instrumentation (SOI)"],
    });
    expect(validDeptOnly.success).toBe(true);
  });
});
