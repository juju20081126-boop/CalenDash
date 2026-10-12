import { useMemo } from "react";
import {
  format, startOfMonth, endOfMonth, startOfWeek, endOfWeek, addDays, isSameMonth, isToday, isWeekend,
} from "date-fns";
import { tintStyle } from "../utils/colors.js";
import { formatMinutes } from "../utils/time.js";

const MAX_ITEMS = 3;

export default function MonthGrid({ anchor, byDate, onDay, onOpen }) {
  const days = useMemo(() => {
    const out = [];
    let d = startOfWeek(startOfMonth(anchor), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(anchor), { weekStartsOn: 1 });
    while (d <= end) { out.push(d); d = addDays(d, 1); }
    return out;
  }, [anchor]);

  return (
    <div className="mgrid">
      <div className="mgrid-head">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="mgrid-body" style={{ gridTemplateRows: `repeat(${days.length / 7}, minmax(0, 1fr))` }}>
        {days.map((day) => {
          const key = format(day, "yyyy-MM-dd");
          const list = (byDate.get(key) || []).slice().sort((a, b) => (a.allDay === b.allDay ? (a.start ?? 0) - (b.start ?? 0) : a.allDay ? -1 : 1));
          const extra = list.length - MAX_ITEMS;
          return (
            <div
              key={key}
              className={`mgrid-cell ${isSameMonth(day, anchor) ? "" : "is-out"} ${isWeekend(day) ? "is-weekend" : ""}`}
              onClick={() => onDay(day)}
            >
              <span className={`mgrid-num ${isToday(day) ? "is-today" : ""}`}>{format(day, "d")}</span>
              {list.slice(0, MAX_ITEMS).map((it) => (
                <button
                  key={it.key}
                  className={`mgrid-item ${it.allDay ? "is-allday" : ""} ${it.done ? "is-done" : ""}`}
                  style={tintStyle(it.color)}
                  onClick={(e) => { e.stopPropagation(); onOpen(it); }}
                  title={it.title}
                >
                  {!it.allDay && <span className="mgrid-time">{formatMinutes(it.start).replace(":00", "").replace(" ", "").toLowerCase()}</span>}
                  <span className="mgrid-title">{it.title}</span>
                </button>
              ))}
              {extra > 0 && <span className="mgrid-more">+{extra} more</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
