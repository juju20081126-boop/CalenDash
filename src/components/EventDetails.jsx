import { format } from "date-fns";
import { LuClock, LuMapPin, LuCalendarDays, LuAlignLeft } from "react-icons/lu";
import { Modal } from "./ui.jsx";
import { formatMinutes } from "../utils/time.js";

/** Read-only details for an event that comes from a connected calendar. */
export default function EventDetails({ item, onClose }) {
  return (
    <Modal open={!!item} onClose={onClose} title={item?.title || ""} width={420}>
      {item && (
        <div className="details">
          <div className="details-row">
            <LuClock />
            <span>
              {format(new Date(`${item.date}T00:00:00`), "EEEE, MMMM d")}
              {item.allDay ? " · All day" : ` · ${formatMinutes(item.start)} – ${formatMinutes(item.end)}`}
            </span>
          </div>
          <div className="details-row">
            <LuCalendarDays />
            <span className="details-cal"><i style={{ background: item.color }} />{item.calendarName}</span>
          </div>
          {item.location && (
            <div className="details-row"><LuMapPin /><span>{item.location}</span></div>
          )}
          {item.notes && (
            <div className="details-row details-notes"><LuAlignLeft /><span>{item.notes}</span></div>
          )}
          <p className="details-hint">This event is synced from {item.calendarName}. Edit it in its original calendar app.</p>
        </div>
      )}
    </Modal>
  );
}
