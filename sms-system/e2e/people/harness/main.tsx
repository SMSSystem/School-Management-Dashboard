import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../../../src/index.css";
import Harness from "./Harness";

// Mounts the people-list test page (Harness.tsx) for e2e/people/people.spec.ts. `?theme=dark` turns on dark mode.

if (new URLSearchParams(location.search).get("theme") === "dark")
  document.documentElement.classList.add("dark");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Harness />
  </StrictMode>,
);
