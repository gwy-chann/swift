import {
  LayoutDashboard,
  Boxes,
  ShoppingCart,
  History,
  Search,
  BarChart3,
  Users,
  Tags,
  ShieldCheck,
  Clock,
  Wrench,
  BookOpen,
} from "lucide-react";
import { AdminNavItem, AdminUserMeta } from "./types";

/**
 * Authoritative navigation items for Admin Portal
 * Replicates the menu items and categories from mockup/admin.html
 */
export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  // Store Intelligence
  {
    id: "dashboard",
    label: "Admin Dashboard",
    href: "/admin",
    category: "Store Intelligence",
    icon: LayoutDashboard,
  },
  {
    id: "inventory",
    label: "Inventory & Stock",
    href: "/admin/inventory",
    category: "Store Intelligence",
    icon: Boxes,
  },
  {
    id: "pos",
    label: "Point of Sale (POS)",
    href: "/admin/pos",
    category: "Store Intelligence",
    icon: ShoppingCart,
  },
  {
    id: "repairs",
    label: "Workshop Repairs",
    href: "/admin/repairs",
    category: "Store Intelligence",
    icon: Wrench,
  },
  {
    id: "history",
    label: "Purchase History",
    href: "/admin/history",
    category: "Store Intelligence",
    icon: History,
  },
  {
    id: "motomatcher",
    label: "MotoMatcher Search",
    href: "/admin/motomatcher",
    category: "Store Intelligence",
    icon: Search,
  },
  {
    id: "reports",
    label: "Reports & Analytics",
    href: "/admin/reports",
    category: "Store Intelligence",
    icon: BarChart3,
  },

  // Administration
  {
    id: "users",
    label: "Staff Management",
    href: "/admin/users",
    category: "Administration",
    icon: Users,
  },
  {
    id: "attendance",
    label: "Staff Attendance",
    href: "/admin/attendance",
    category: "Administration",
    icon: Clock,
  },
  {
    id: "pricing",
    label: "Pricing & Labor Rates",
    href: "/admin/rates",
    category: "Administration",
    icon: Tags,
  },
  {
    id: "settings",
    label: "Audit Logs",
    href: "/admin/logs",
    category: "Administration",
    icon: ShieldCheck,
  },
  {
    id: "manual",
    label: "User Manual",
    href: "/admin/manual",
    category: "Administration",
    icon: BookOpen,
  },
];

/**
 * Default admin user profile displayed in sidebar footer
 */
export const DEFAULT_ADMIN_USER: AdminUserMeta = {
  name: "Carlos Rodriguez",
  role: "System Admin",
  avatarInitials: "CR",
  email: "admin@swift.local",
};

/**
 * Derives current view title dynamically from pathname
 */
export function getAdminViewTitle(pathname: string): string {
  if (!pathname || pathname === "/admin") {
    return "Admin Dashboard";
  }

  const matchingItem = ADMIN_NAV_ITEMS.find((item) => {
    if (item.href === "/admin") {
      return pathname === "/admin";
    }
    return pathname.startsWith(item.href);
  });

  return matchingItem ? matchingItem.label : "Admin Management";
}
