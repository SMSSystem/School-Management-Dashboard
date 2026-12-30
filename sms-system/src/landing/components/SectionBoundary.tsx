import { Component, type ReactNode } from "react";

// Errors never blank the page (LANDING_REDESIGN_SPEC.md, 7.9; ENGINEERING_PRINCIPLES.md, 7). Without a boundary, an
// error thrown while hydrating one section makes React drop the whole prerendered page. Each interactive section sits
// in one of these; its fallback is that section's still, no-JavaScript version, so the visitor can still read it.
export default class SectionBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
