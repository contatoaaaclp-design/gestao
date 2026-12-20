import React from "react";
import { createRoot } from "react-dom/client";
import { DataProvider } from "./data";
import App from "./App";
import "./style.css";
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <DataProvider>
      <App />
    </DataProvider>
  </React.StrictMode>,
);
