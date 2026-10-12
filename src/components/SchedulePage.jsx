import { useMemo, useRef, useState } from "react";
import {
  format, startOfWeek, addDays, addWeeks, addMonths, isSameMonth, isSameYear, isToday,
} from "date-fns";
import { LuChevronLeft, LuChevronRight, LuChevronDown, LuPlus } from "react-icons/lu";
import { useCalendarItems } from "../hooks/useCalendarItems.js";
import { Button, Chip } from "./ui.jsx";
import TimeGrid from "./TimeGrid.jsx";
import MonthGrid from "./MonthGrid.jsx";
import SwipePager from "./SwipePager.jsx";

const VIEWS = [
  { key: "day", label: "Day" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
];

function rangeTitle(view, anchor) {
  if (view === "day") return format(anchor, "EEEE, d MMMM yyyy");
  if (view === "month") return format(anchor, "MMMM yyyy");
  const start = startOfWeek(anchor, { weekStartsOn: 1 });
  const end = addDays(start, 6);
  if (isSameMonth(start, end)) return `${format(start, "dd")}–${format(end, "dd")} ${format(end, "MMMM yyyy")}`;
  if (isSameYear(start, end)) return `${format(start, "d MMM")} – ${format(end, "d MMM yyyy")}`;
  return `${format(start, "d MMM yyyy")} – ${format(end, "d MMM yyyy")}`;
}

export default function SchedulePage({ anchor, setAnchor, view, setView, onNew, onOpen }) {
  const [only, setOnly] = useState(null); // null = All
  const { byDate, sources: allSources } = useCalendarItems(only);
  const sources = allSources.filter((s) => s.visible);

  const toggleSource = (id) => {
    setOnly((prev) => {
      const next = new Set(prev || []);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next.size === 0 || next.size === sources.length ? null : next;
    });
  };

  const pager = useRef(null);
  const step = (dir) => {
    setAnchor((a) => (view === "day" ? addDays(a, dir) : view === "week" ? addWeeks(a, dir) : addMonths(a, dir)));
  };

  const days = useMemo(() => {
    if (view === "day") return [anchor];
    const start = startOfWeek(anchor, { weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [anchor, view]);

  const onToday = view === "month" ? isSameMonth(anchor, new Date()) : days.some((d) => isToday(d));

  return (
    <div className="page schedule">
      <div className="sched-bar">
        <div className="sched-title-wrap">
          <h1 className="sched-title">{rangeTitle(view, anchor)}</h1>
          <div className="sched-nav">
            <button className="icon-btn icon-btn-sm" aria-label="Previous" onClick={() => pager.current?.page(-1)}><LuChevronLeft /></button>
            <button className="icon-btn icon-btn-sm" aria-label="Next" onClick={() => pager.current?.page(1)}><LuChevronRight /></button>
            <button className={`btn btn-secondary btn-sm ${onToday ? "is-muted" : ""}`} onClick={() => setAnchor(new Date())}>Today</button>
          </div>
        </div>

        <div className="sched-filters">
          <div className="chips" role="group" aria-label="Show calendars">
            <Chip active={!only} onClick={() => setOnly(null)}>All</Chip>
            {sources.map((s) => (
              <Chip key={s.id} active={!!only?.has(s.id)} color={s.color} onClick={() => toggleSource(s.id)}>
                {s.name}
              </Chip>
            ))}
          </div>
          <div className="sched-actions">
            <label className="select-pill">
              <span className="sr-only">View</span>
              <select value={view} onChange={(e) => setView(e.target.value)}>
                {VIEWS.map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
              </select>
              <LuChevronDown aria-hidden="true" />
            </label>
            <Button variant="primary" size="sm" icon={<LuPlus />} onClick={() => onNew({ kind: "event", date: view === "day" ? anchor : new Date() })}>
              Add Event
            </Button>
          </div>
        </div>
      </div>

      <div className="sched-body">
        <SwipePager ref={pager} onPage={step}>
          {view === "month" ? (
            <MonthGrid
              anchor={anchor}
              byDate={byDate}
              onDay={(day) => { setAnchor(day); setView("day"); }}
              onOpen={onOpen}
            />
          ) : (
            <TimeGrid
              days={days}
              byDate={byDate}
              onSlot={(date, start) => onNew({ kind: "event", date, start })}
              onOpen={onOpen}
            />
          )}
        </SwipePager>
      </div>
    </div>
  );
}
