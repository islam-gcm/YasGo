import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { logoUrl } from "./assets";
import "./styles.css";
import "./experience.css";

document.getElementById("app-icon").href = logoUrl;
createRoot(document.getElementById("root")).render(<StrictMode><App /></StrictMode>);
