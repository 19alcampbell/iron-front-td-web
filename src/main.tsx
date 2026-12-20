import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

const blockZoom = (event: Event) => event.preventDefault();
document.addEventListener("gesturestart", blockZoom, { passive: false });
document.addEventListener("gesturechange", blockZoom, { passive: false });
document.addEventListener("dblclick", blockZoom, { passive: false });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
