import { useState, useCallback, useRef, useMemo } from "react";
import {
  format, startOfMonth, endOfMonth, startOfWeek, endOfWeek,
  addDays, addMonths, subMonths, addWeeks, subWeeks,
  isSameMonth, isSameDay, isToday,
} from "date-fns";

export function useCalendar() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [direction, setDirection] = useState(0);
  const [viewMode, setViewMode] = useState("month");
  const animating = useRef(false);

  const days = useMemo(() => {
    if (viewMode === "week") {
      const weekStart = startOfWeek(currentDate);
      const result = [];
      for (let i = 0; i < 7; i++) result.push(addDays(weekStart, i));
      return result;
    }
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(monthStart);
    const calStart = startOfWeek(monthStart);
    const calEnd = endOfWeek(monthEnd);
    const result = [];
    let day = calStart;
    while (day <= calEnd) { result.push(day); day = addDays(day, 1); }
    return result;
  }, [currentDate, viewMode]);

  const navigate = useCallback((dir) => {
    if (animating.current) return;
    animating.current = true;
    setDirection(dir);
    setCurrentDate((d) => dir > 0
      ? (viewMode === "week" ? addWeeks(d, 1) : addMonths(d, 1))
      : (viewMode === "week" ? subWeeks(d, 1) : subMonths(d, 1))
    );
    setTimeout(() => { animating.current = false; }, 350);
  }, [viewMode]);

  const next = useCallback(() => navigate(1), [navigate]);
  const prev = useCallback(() => navigate(-1), [navigate]);
  const goToday = useCallback(() => {
    setDirection(0);
    setCurrentDate(new Date());
  }, []);
  const toggleView = useCallback(() => {
    setViewMode((v) => v === "month" ? "week" : "month");
  }, []);

  return {
    currentDate, days, direction, viewMode,
    label: viewMode === "week"
      ? `${format(days[0], "MMM d")} – ${format(days[6], "MMM d, yyyy")}`
      : format(currentDate, "MMMM yyyy"),
    next, prev, goToday, toggleView,
    setViewMode,
    isSameMonth: (d) => isSameMonth(d, currentDate),
    isToday: (d) => isToday(d),
    isSameDay: (a, b) => isSameDay(a, b),
  };
}
