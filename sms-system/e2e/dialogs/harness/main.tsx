import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../../../src/index.css";
import { ToastProvider } from "../../../src/lib/ToastContext";
import Harness from "./Harness";

// Mounts the dialog test page (Harness.tsx) for e2e/dialogs/dialogs.spec.ts. `?theme=dark` turns on dark mode.

if (new URLSearchParams(location.search).get("theme") === "dark")
  document.documentElement.classList.add("dark");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ToastProvider>
      <Harness />
    </ToastProvider>
  </StrictMode>,
);
