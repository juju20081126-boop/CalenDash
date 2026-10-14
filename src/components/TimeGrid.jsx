import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { format, isToday, isWeekend } from "date-fns";
import { LuEllipsis, LuMapPin, LuCheck } from "react-icons/lu";
import { layoutDay } from "../utils/events.js";
import { minutesOfDay } from "../utils/time.js";
import { tintStyle } from "../utils/colors.js";
import { POP, SPRING_SNAPPY } from "../utils/motion.js";

// Motion owns the transform of these, so the press feedback lives here rather than in CSS :active.
const PRESS_EVT = { scale: 0.98 };
const PRESS_CHIP = { scale: 0.94 };

const HOUR = 64;
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const MAX_ALLDAY = 3;

function shortTime(min) {
  const h24 = Math.floor(min / 60) % 24;
  const m = min % 60;
  const ap = h24 >= 12 ? "pm" : "am";
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${String(m).padStart(2, "0")}${ap}`;
}

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30 * 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function EventBlock({ item, onOpen }) {
  const top = (item.start / 60) * HOUR;
  const height = Math.max(22, ((item.end - item.start) / 60) * HOUR - 3);
  const width = 100 / item.cols;
  const compact = height < 44;
  return (
    <motion.div
      {...POP}
      transition={SPRING_SNAPPY}
      whileTap={PRESS_EVT}
      className={`evt ${compact ? "is-compact" : ""} ${item.readOnly ? "is-synced" : ""}`}
      style={{
        ...tintStyle(item.color),
        top: top + 1,
        height,
        left: `calc(${item.col * width}% + 3px)`,
        width: `calc(${width}% - 6px)`,
      }}
      role="button"
      tabIndex={0}
      onClick={(e) => { e.stopPropagation(); onOpen(item); }}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(item); } }}
      aria-label={`${item.title}, ${shortTime(item.start)} to ${shortTime(item.end)}`}
    >
      <div className="evt-top">
        <span className="evt-title">{item.title}</span>
        {!compact && <LuEllipsis className="evt-more" aria-hidden="true" />}
      </div>
      {!compact && <div className="evt-time">{shortTime(item.start)} - {shortTime(item.end)}</div>}
      {!compact && height > 84 && (item.location || item.calendarName) && (
        <span className="evt-pill">
          {item.location ? <><LuMapPin /> {item.location}</> : <><LuCheck /> {item.calendarName}</>}
        </span>
      )}
    </motion.div>
  );
}

// `ref` is passed through so AnimatePresence's popLayout can measure a chip as it leaves.
function AllDayChip({ item, onOpen, ref }) {
  return (
    <motion.button
      ref={ref}
      layout="position"
      {...POP}
      transition={SPRING_SNAPPY}
      whileTap={PRESS_CHIP}
      className={`allday-chip ${item.done ? "is-done" : ""}`}
      style={tintStyle(item.color)}
      onClick={() => onOpen(item)}
      title={item.title}
    >
      {item.source === "task" && <span className="allday-check" aria-hidden="true">{item.done ? <LuCheck /> : null}</span>}
      <span className="allday-text">{item.title}</span>
    </motion.button>
  );
}

export default function TimeGrid({ days, byDate, onSlot, onOpen }) {
  const scrollRef = useRef(null);
  const now = useNow();
  const nowMin = minutesOfDay(now);
  const showsToday = days.some((d) => isToday(d));
  const [expanded, setExpanded] = useState(false);

  // Start scrolled near "now" (or the morning) when the grid first appears or
  // switches between day and week. Paging to another week keeps your place.
  useEffect(() => {
    // Wait a frame so the flex layout has its final height before scrolling.
    const frame = requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (!el) return;
      const target = showsToday ? Math.max(0, nowMin - 90) : 7 * 60;
      el.scrollTop = (target / 60) * HOUR;
    });
    return () => cancelAnimationFrame(frame);
  // Not on every minute tick or week change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days.length]);

  const columns = days.map((day) => {
    const key = format(day, "yyyy-MM-dd");
    const list = byDate.get(key) || [];
    return {
      day,
      key,
      allDay: list.filter((it) => it.allDay),
      timed: layoutDay(list),
    };
  });
  const maxAllDay = Math.max(0, ...columns.map((c) => c.allDay.length));
  const template = { gridTemplateColumns: `64px repeat(${days.length}, minmax(0, 1fr))` };

  const slotClick = (day) => (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const minutes = Math.max(0, Math.min(23 * 60 + 30, Math.floor((y / HOUR) * 2) * 30));
    onSlot(day, minutes);
  };

  return (
    <div className={`tgrid ${days.length === 1 ? "is-day" : ""}`}>
      <div className="tgrid-head" style={template}>
        <span />
        {columns.map(({ day, key }) => (
          <div key={key} className={`tgrid-dow ${isToday(day) ? "is-today" : ""} ${isWeekend(day) ? "is-weekend" : ""}`}>
            <span>{days.length === 1 ? format(day, "EEEE, d") : `${format(day, "d")} - ${format(day, "EEE")}`}</span>
          </div>
        ))}
      </div>

      {maxAllDay > 0 && (
        <div className="tgrid-allday" style={template}>
          <span className="tgrid-allday-label">All day</span>
          {columns.map(({ key, day, allDay }) => {
            const shown = expanded ? allDay : allDay.slice(0, MAX_ALLDAY);
            const extra = allDay.length - shown.length;
            return (
              <div key={key} className={`tgrid-allday-cell ${isWeekend(day) ? "is-weekend" : ""}`}>
                {/* Chips that come or go (a calendar toggled, an event added) pop in place; a new week arrives as is. */}
                <AnimatePresence initial={false} mode="popLayout">
                  {shown.map((it) => <AllDayChip key={it.key} item={it} onOpen={onOpen} />)}
                </AnimatePresence>
                {extra > 0 && (
                  <button className="allday-more" onClick={() => setExpanded(true)}>+{extra} more</button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="tgrid-scroll" ref={scrollRef}>
        <div className="tgrid-body" style={{ ...template, height: 24 * HOUR }}>
          <div className="tgrid-gutter">
            {HOURS.map((h) => (
              <span key={h} className="tgrid-hour" style={{ top: h * HOUR }}>
                {h === 0 ? "" : `${String(h).padStart(2, "0")}:00`}
              </span>
            ))}
            {showsToday && (
              <span className="now-pill" style={{ top: (nowMin / 60) * HOUR }}>
                {format(now, "H:mm")}
              </span>
            )}
          </div>
          {columns.map(({ day, key, timed }) => (
            <div
              key={key}
              className={`tgrid-col ${isWeekend(day) ? "is-weekend" : ""}`}
              onClick={slotClick(day)}
              aria-label={`${format(day, "EEEE, MMMM d")} — click an empty time to add an event`}
            >
              <AnimatePresence initial={false}>
                {timed.map((it) => <EventBlock key={it.key} item={it} onOpen={onOpen} />)}
              </AnimatePresence>
              {isToday(day) && (
                <span className="now-line" style={{ top: (nowMin / 60) * HOUR }}>
                  <span className="now-dot" />
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
