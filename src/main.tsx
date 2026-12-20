import React from "react";
import { createRoot } from "react-dom/client";
import { DataProvider } from "./data";
import App from "./App";
import { PwaControls } from "./PwaControls";
import "./style.css";
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <DataProvider>
      <App />
      <PwaControls />
    </DataProvider>
  </React.StrictMode>,
);
