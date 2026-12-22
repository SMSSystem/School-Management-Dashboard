import { describe, expect, it } from "vitest";
import { flat } from "./sourceText";
import toggle from "@/components/RegistrationDirectoryToggle.tsx?raw";

// The switch and its keep-fresh check both record what they wrote in the local copy of the entry. Without that,
// keep-fresh found the entry stale again (old logoSource) and wrote the same fields a second time.
describe("RegistrationDirectoryToggle", () => {
  const src = flat(toggle);
  it("records each write in the local entry, after the switch and after keep-fresh", () => {
    expect(src).toContain(
      flat(
        "const recordWrite = (fields: Partial<RegistrationDirectoryEntry>) => setEntry((prev) => ({ ...(prev ?? ({} as RegistrationDirectoryEntry)), ...fields }) as RegistrationDirectoryEntry);",
      ),
    );
    const writeThenRecord = flat(
      "await writeEntry(institutionId, fields, user.uid); recordWrite(fields);",
    );
    expect(src.split(writeThenRecord).length - 1).toBe(2);
  });

  it("decides what keep-fresh rewrites through keepFreshPlan, and logs a refused write quietly", () => {
    expect(src).toContain(flat("const plan = keepFreshPlan({"));
    expect(src).toContain(
      flat(
        "reportError(err, { what: 'the registration directory', quiet: true })",
      ),
    );
  });
});
