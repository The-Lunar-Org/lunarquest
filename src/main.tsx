import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { PlatformProvider } from "./platform/PlatformProvider";
import { recordError } from "./lib/errorJournal";
import "./index.css";

// Global error shields to prevent unhandled promise rejections and silent crashes. Each
// intercepted error also enters the bounded, scrubbed journal used by support diagnostics.
if (typeof window !== "undefined") {
  window.addEventListener("unhandledrejection", (event) => {
    console.error("LunarQuest unhandled promise rejection intercepted:", event.reason);
    recordError(event.reason);
    event.preventDefault();
  });
  window.addEventListener("error", (event) => {
    console.error("LunarQuest uncaught runtime error intercepted:", event.error || event.message);
    recordError(event.error || event.message);
  });
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      <PlatformProvider>
        <App />
      </PlatformProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
