import { describe, expect, it } from "vitest";
import { formatNavbarDisplayName } from "./format-name";

describe("formatNavbarDisplayName", () => {
  it("returns short names unchanged", () => {
    expect(formatNavbarDisplayName("Aarav Sharma")).toBe("Aarav Sharma");
    expect(formatNavbarDisplayName("  Maya   Patel ")).toBe("Maya Patel");
  });

  it("formats long 2-word and 3-word names as initials plus full last name", () => {
    expect(formatNavbarDisplayName("Pranav Kumar Sharma")).toBe("P. K. Sharma");
    expect(formatNavbarDisplayName("Christopher Washington")).toBe(
      "C. Washington",
    );
    expect(formatNavbarDisplayName("Aarav Singh", 10)).toBe("A. Singh");
  });

  it("keeps single long words intact for CSS truncation", () => {
    expect(formatNavbarDisplayName("Supercalifragilisticexpialidocious")).toBe(
      "Supercalifragilisticexpialidocious",
    );
  });

  it("handles empty or whitespace-only input safely", () => {
    expect(formatNavbarDisplayName("   ")).toBe("");
  });
});
