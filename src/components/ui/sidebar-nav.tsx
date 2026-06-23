import type { LucideIcon } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

export type SidebarNavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  badge?: number | string;
  onClick?: () => void;
};

export type SidebarNavGroup = {
  heading?: string;
  items: SidebarNavItem[];
};

const ITEM_BASE =
  "group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-sidebar-foreground/75 transition-colors duration-150 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";
const ITEM_ACTIVE =
  "!bg-gradient-brand !text-primary-foreground shadow-soft before:absolute before:left-0 before:top-1/2 before:h-6 before:w-1 before:-translate-y-1/2 before:rounded-r before:bg-primary-foreground/80";

function SidebarNavLink({ item, collapsed }: { item: SidebarNavItem; collapsed: boolean }) {
  const { to, label, icon: Icon, exact, badge, onClick } = item;

  if (onClick) {
    return (
      <button
        onClick={onClick}
        title={collapsed ? label : undefined}
        className={cn(ITEM_BASE, collapsed && "justify-center px-0")}
      >
        <Icon className="h-5 w-5 shrink-0" strokeWidth={1.75} />
        {!collapsed && <span className="truncate">{label}</span>}
        {!collapsed && badge != null && (
          <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-primary/15 px-1.5 text-[10px] font-semibold text-primary">
            {badge}
          </span>
        )}
      </button>
    );
  }

  return (
    <Link
      to={to}
      title={collapsed ? label : undefined}
      activeOptions={{ exact: exact ?? false }}
      className={cn(ITEM_BASE, collapsed && "justify-center px-0")}
      activeProps={{ className: ITEM_ACTIVE }}
    >
      <Icon className="h-5 w-5 shrink-0" strokeWidth={1.75} />
      {!collapsed && <span className="truncate">{label}</span>}
      {!collapsed && badge != null && (
        <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-primary/15 px-1.5 text-[10px] font-semibold text-primary">
          {badge}
        </span>
      )}
    </Link>
  );
}

export function SidebarNavGroups({
  groups,
  collapsed,
  className,
}: {
  groups: SidebarNavGroup[];
  collapsed: boolean;
  className?: string;
}) {
  return (
    <nav className={cn("flex-1 space-y-4 px-3 py-2", className)}>
      {groups.map((group, idx) => (
        <div key={group.heading ?? idx} className="space-y-1">
          {group.heading && !collapsed && (
            <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/40">
              {group.heading}
            </span>
          )}
          {group.items.map((item) => (
            <SidebarNavLink key={item.to || item.label} item={item} collapsed={collapsed} />
          ))}
        </div>
      ))}
    </nav>
  );
}
