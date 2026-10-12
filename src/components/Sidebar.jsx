import { motion } from "framer-motion";
import { LuTimer, LuKeyboard, LuPanelLeft } from "react-icons/lu";
import { NAV, PAGE_META } from "../navigation.jsx";
import { useData } from "../store/dataStore.jsx";
import { Avatar, Logo } from "./ui.jsx";
import { SPRING } from "../utils/motion.js";

function NavItem({ item, active, collapsed, badge, onClick }) {
  return (
    <button
      className={`nav-item ${active ? "is-active" : ""}`}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      title={collapsed ? item.label : undefined}
    >
      {active && <motion.span layoutId="nav-active" className="nav-active" transition={SPRING} />}
      <span className="nav-icon">{item.icon}</span>
      <span className="nav-label">{item.label}</span>
      {badge ? <span className="nav-badge">{badge}</span> : item.key && <kbd className="nav-kbd">{item.key}</kbd>}
    </button>
  );
}

export default function Sidebar({ page, onNavigate, collapsed, onToggleCollapse, onFocus, onShortcuts }) {
  const { profile, tasks } = useData();
  const overdue = tasks.filter((t) => t.overdue).length;

  return (
    <aside className={`sidebar ${collapsed ? "is-collapsed" : ""}`}>
      <div className="sidebar-top">
        <div className="sidebar-brand">
          <Logo size={40} />
          <span className="sidebar-name">CalenDash</span>
        </div>
        <button className="sidebar-toggle" onClick={onToggleCollapse} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
          <LuPanelLeft />
        </button>
      </div>

      <nav className="sidebar-nav" aria-label="Main">
        <div className="nav-heading">Main menu</div>
        {NAV.map((item) => (
          <NavItem
            key={item.id}
            item={item}
            collapsed={collapsed}
            active={page === item.id}
            badge={item.id === "tasks" && overdue > 0 ? overdue : null}
            onClick={() => onNavigate(item.id)}
          />
        ))}

        <div className="nav-heading">Tools</div>
        <NavItem item={{ label: "Focus timer", icon: <LuTimer />, key: "F" }} collapsed={collapsed} onClick={onFocus} />
        <NavItem item={{ label: "Shortcuts", icon: <LuKeyboard />, key: "?" }} collapsed={collapsed} onClick={onShortcuts} />
      </nav>

      <div className="sidebar-bottom">
        <NavItem
          item={PAGE_META.settings}
          collapsed={collapsed}
          active={page === "settings"}
          onClick={() => onNavigate("settings")}
        />
        <div className="nav-heading">Account</div>
        <button className="account" onClick={() => onNavigate("settings")} title={collapsed ? profile.name : undefined}>
          <Avatar name={profile.name} size={38} />
          <span className="account-text">
            <span className="account-name">{profile.name || "You"}</span>
            <span className="account-sub">{profile.school || "Local profile"}</span>
          </span>
        </button>
      </div>
    </aside>
  );
}
