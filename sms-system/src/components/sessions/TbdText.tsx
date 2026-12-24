// "TBD" that screen readers say as "to be determined" (docs/miscellaneous-specs/SESSION_CHANGES_SPEC.md, 9.3): the
// title alone isn't read by every screen reader, and keyboard and touch users can't open its tooltip, so the visible
// letters are hidden from them and the words are read instead. The title stays for mouse users.
export function TbdText() {
  return (
    <abbr title="to be determined" className="no-underline">
      <span aria-hidden="true">TBD</span>
      <span className="sr-only">to be determined</span>
    </abbr>
  );
}

/** "Postponed · new date TBD" or "Postponed · moved to 12 Jan", the words cards and columns use (SC3, SC16). */
export function PostponedText({ movedTo }: { movedTo: string | null }) {
  return movedTo ? (
    <>Postponed · moved to {movedTo}</>
  ) : (
    <>
      Postponed · new date <TbdText />
    </>
  );
}
