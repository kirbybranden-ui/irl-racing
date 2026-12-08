import React from "react";
import ReactDOM from "react-dom/client";
import UserAgreementGate from "./components/auth/UserAgreementGate";
import App from "./App.jsx";
import MerchPreview from "./pages/MerchPreview.jsx";
import DesktopNavigation from "./components/layout/DesktopNavigation.jsx";
import "./styles/brlGlobalTheme.css";
import "./styles/racewayTheme.css";
import "./styles/mobileFlow.css";
import MobileTableFlow from "./components/layout/MobileTableFlow";

document.documentElement.dataset.brlTheme = "raceway";

const isMerch = /^\/merch\/?$/i.test(window.location.pathname);

if (isMerch) {
  const robots = document.createElement("meta");
  robots.name = "robots";
  robots.content = "noindex, nofollow";
  document.head.append(robots);
  const referrer = document.createElement("meta");
  referrer.name = "referrer";
  referrer.content = "no-referrer";
  document.head.append(referrer);
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {isMerch ? <MerchPreview /> : <UserAgreementGate>
      <MobileTableFlow />
      <DesktopNavigation />
      <App />
    </UserAgreementGate>}
  </React.StrictMode>
);
