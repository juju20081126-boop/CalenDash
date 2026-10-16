import {
  LuHouse, LuClock, LuClipboardList, LuSquareCheckBig, LuNotebookPen, LuBookOpen, LuSparkles, LuSettings,
} from "react-icons/lu";

export const NAV = [
  { id: "overview", label: "Overview", icon: <LuHouse />, key: "1" },
  { id: "schedule", label: "Schedule", icon: <LuClock />, key: "2" },
  { id: "tasks", label: "Tasks", icon: <LuClipboardList />, key: "3" },
  { id: "todos", label: "To-dos", icon: <LuSquareCheckBig />, key: "4" },
  { id: "notes", label: "Notes", icon: <LuNotebookPen />, key: "5" },
  { id: "classes", label: "Classes", icon: <LuBookOpen />, key: "6" },
  { id: "copilot", label: "Copilot", icon: <LuSparkles />, key: "7" },
];

export const PAGE_META = {
  ...Object.fromEntries(NAV.map((n) => [n.id, n])),
  settings: { id: "settings", label: "Settings", icon: <LuSettings />, key: "8" },
};
