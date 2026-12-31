import BottomBar from "./components/BottomBar";
import CtaBand from "./components/CtaBand";
import EverythingIncluded from "./components/EverythingIncluded";
import FaqSection from "./components/FaqSection";
import FeatureStory from "./components/FeatureStory";
import Header from "./components/Header";
import Hero from "./components/Hero";
import LandingFooter from "./components/LandingFooter";
import LiveRegister from "./components/LiveRegister";
import ImportSection from "./components/ImportSection";
import PrivacyBand from "./components/PrivacyBand";
import ProgressBar from "./components/ProgressBar";
import RoleSwitcher from "./components/RoleSwitcher";
import SectionBoundary from "./components/SectionBoundary";
import StepCards from "./components/StepCards";
import WorkflowCards from "./components/WorkflowCards";
import { useCurrentSection } from "./hooks/useCurrentSection";
import { useInView } from "./hooks/useInView";
import { nav, ui } from "./content";

// The sections the header menu links to, by id ("#features" -> "features"). Only these can light a menu link.
const LINKED = nav.map((item) => item.href.slice(1));

// The public landing page (docs/miscellaneous-specs/LANDING_PAGE_SPEC.md). Rendered to HTML at build time
// (entry-server.tsx) and brought to life in the browser (main.tsx). The first render must be the same in both places,
// so nothing here reads the browser before an effect runs.
//
// Landmarks: skip link, header (banner), main, footer (contentinfo, outside main). One h1 (the hero), an h2 per
// section, h3 for items (Who it's for hides its h3s visually once its tabs name them), except the FAQ, whose questions are <details> summaries with no heading (7.2).
export default function LandingPage() {
  // A 1px marker at the very top: while it is on screen the header splits over the hero.
  const [topRef, atTop] = useInView<HTMLDivElement>();
  const [heroCtaRef, heroCtaVisible] = useInView<HTMLDivElement>();
  const current = useCurrentSection(LINKED);

  return (
    <>
      <a
        href="#main"
        className="sr-only z-[60] rounded-full bg-primary px-4 py-2 font-ui font-bold text-on-primary focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {ui.skipLink}
      </a>
      <ProgressBar />
      <div
        ref={topRef}
        className="absolute top-0 h-px w-px"
        aria-hidden="true"
      />
      <Header atTop={atTop} current={current} />
      {/* tabIndex -1 lets the skip link move focus here in every browser. */}
      <main id="main" tabIndex={-1} className="outline-none">
        <Hero ctaRef={heroCtaRef} />
        <FeatureStory />
        {/* Interactive sections sit in a boundary whose fallback is their still version (7.9). */}
        <SectionBoundary fallback={<WorkflowCards still />}>
          <WorkflowCards />
        </SectionBoundary>
        <SectionBoundary fallback={<LiveRegister still />}>
          <LiveRegister />
        </SectionBoundary>
        <SectionBoundary fallback={<RoleSwitcher still />}>
          <RoleSwitcher />
        </SectionBoundary>
        <SectionBoundary fallback={<ImportSection still />}>
          <ImportSection />
        </SectionBoundary>
        <SectionBoundary fallback={<EverythingIncluded still />}>
          <EverythingIncluded />
        </SectionBoundary>
        <StepCards />
        <PrivacyBand />
        <FaqSection />
        <CtaBand />
      </main>
      <LandingFooter />
      <BottomBar visible={!heroCtaVisible && !atTop} />
    </>
  );
}
