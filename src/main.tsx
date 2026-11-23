import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { PlatformProvider } from "./platform/PlatformProvider";
import "./index.css";

// Global error shields to prevent unhandled promise rejections and silent crashes
if (typeof window !== "undefined") {
  window.addEventListener("unhandledrejection", (event) => {
    console.error("LunarQuest unhandled promise rejection intercepted:", event.reason);
    event.preventDefault();
  });
  window.addEventListener("error", (event) => {
    console.error("LunarQuest uncaught runtime error intercepted:", event.error || event.message);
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
