import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Navbar from "./components/Navbar";
import ProPaywallModal from "./components/ProPaywallModal";
import { ToastContainer } from "./components/ToastNotification";
import VillageHome from "./pages/VillageHome";
import WorkflowStudio from "./pages/WorkflowStudio";
import "./App.css";

export default function App() {
  return (
    <div className="clash-app-shell">
      <Navbar />
      <main className="clash-main-viewport">
        <Routes>
          <Route path="/" element={<VillageHome />} />
          <Route path="/create-workflow" element={<WorkflowStudio />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <ProPaywallModal />
      <ToastContainer />
    </div>
  );
}
