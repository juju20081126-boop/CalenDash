import { LuArrowRight, LuExternalLink } from "react-icons/lu";
import { Button, Logo } from "./ui.jsx";

const TERMS_URL = "https://github.com/juju20081126-boop/CalenDash-releases/blob/main/TERMS_OF_SERVICE.md";

const SUMMARY_POINTS = [
  {
    title: "100% Local-First:",
    body: "Your data is stored exclusively on your device. There are no central servers, no user accounts, and no data harvesting.",
  },
  {
    title: "Third-Party Sync:",
    body: "Calendar feeds (Google, Apple, Outlook) and OAuth tokens stay strictly on your local machine.",
  },
  {
    title: "Optional AI Assistant (Dash):",
    body: "Uses your own AI (an API key, a local model, or an AI tool on your computer). No calendar changes are ever made without your explicit confirmation.",
  },
  {
    title: "License & Liability:",
    body: "Free to use, with all rights reserved, and provided without warranties. You maintain ownership and responsibility for your data.",
  },
];

export default function TermsStep({ onAgree }) {
  const openTerms = (e) => {
    if (typeof window !== "undefined" && window.calendashDesktop?.openExternal) {
      e.preventDefault();
      window.calendashDesktop.openExternal(TERMS_URL);
    }
  };

  return (
    <div className="onboard">
      <div className="onboard-card">
        <div className="onboard-top">
          <Logo size={44} />
        </div>

        <div className="onboard-body">
          <h1 className="onboard-title">Before you start</h1>
          <p className="onboard-sub">
            Please review the key terms of service and privacy principles before using CalenDash.
          </p>

          <div className="terms-summary-card" role="region" aria-label="Terms summary">
            <ol className="terms-points-list">
              {SUMMARY_POINTS.map((pt, i) => (
                <li key={i} className="terms-point-item">
                  <strong>{pt.title}</strong> {pt.body}
                </li>
              ))}
            </ol>
          </div>

          <div className="terms-link-row">
            <a
              href={TERMS_URL}
              target="_blank"
              rel="noreferrer"
              className="terms-full-link"
              onClick={openTerms}
            >
              Read full Terms of Service <LuExternalLink aria-hidden="true" />
            </a>
          </div>

          <div className="onboard-actions">
            <span className="spacer" />
            <Button
              type="button"
              variant="primary"
              className="terms-agree-btn"
              iconEnd={<LuArrowRight />}
              onClick={onAgree}
            >
              I agree
            </Button>
          </div>
        </div>
      </div>
      <p className="onboard-foot">Everything is stored locally on this machine. No sign-up, no tracking.</p>
    </div>
  );
}
