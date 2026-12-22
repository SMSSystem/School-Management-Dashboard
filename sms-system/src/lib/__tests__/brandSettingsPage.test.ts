import { describe, expect, it } from "vitest";
import { flat } from "./sourceText";
import page from "@/scenes/(dashboard)/brand-settings/index.tsx?raw";

// BrandForm reads its fields only when it mounts (react-hook-form's defaultValues). Mounted before the school's
// details had loaded, it started blank, and a save then wiped the motto, phone, email, address and brand colour.
describe("Brand Settings page", () => {
  const src = flat(page);

  it("mounts BrandForm only once the school's details have loaded, and gives each school a fresh form", () => {
    expect(src).toContain(
      flat(
        'if (!initialData) { return <p className="mt-4 text-sm text-gray-400 dark:text-gray-500">Loading brand settings…</p>; }',
      ),
    );
    expect(src).toContain(
      flat(
        "return <BrandForm institutionId={selectedId} initialData={initialData}",
      ),
    );
    expect(src).toContain(
      flat(
        "{selectedId && <SchoolBrandForm key={selectedId} selectedId={selectedId} />}",
      ),
    );
  });

  it("drops a reply for a school that is no longer selected", () => {
    expect(src).toContain(flat("if (!current) return;"));
    expect(src).toContain(flat("return () => { current = false; };"));
  });
});
