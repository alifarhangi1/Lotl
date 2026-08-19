import React from "react";
import { createRoot } from "react-dom/client";
import Garage from "./Garage.jsx";
import "./styles.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Garage />
  </React.StrictMode>
);
