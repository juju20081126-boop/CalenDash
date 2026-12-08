import { LuCircleAlert } from "react-icons/lu";
import { Button } from "./ui.jsx";
import { useData } from "../store/useData.js";

/** Shown while changes can't be saved, so they aren't lost without a word when the app closes. */
export default function SaveWarning() {
  const { saveFailed, exportData } = useData();
  if (!saveFailed) return null;

  return (
    <div className="update-banner-wrap">
      <div className="update-banner is-warning" role="alert">
        <div className="update-banner-text">
          <LuCircleAlert aria-hidden="true" style={{ color: "var(--danger)", flexShrink: 0 }} />
          <span>
            CalenDash can't save your latest changes on this computer, most likely because its storage is full.
            Download a backup so nothing is lost, then delete what you no longer need, like old notes.
          </span>
        </div>
        <div className="update-banner-actions">
          <Button size="sm" variant="primary" onClick={exportData}>Download backup</Button>
        </div>
      </div>
    </div>
  );
}
