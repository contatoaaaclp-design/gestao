import React from "react";
import { createRoot } from "react-dom/client";
import { DataProvider } from "./data";
import App from "./App";
import { PwaControls } from "./PwaControls";
import { ErrorBoundary } from "./ErrorBoundary";
import "./style.css";
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <DataProvider>
        <ErrorBoundary>
          <App />
          <PwaControls />
        </ErrorBoundary>
      </DataProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
