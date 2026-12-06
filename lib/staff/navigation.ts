import {
  ShoppingCart,
  Search,
  History,
  Clock,
  BookOpen,
} from "lucide-react";
import type { DbUserRole } from "../types/auth.ts";
import type { StaffNavItem, StaffUserProfile, StaffShiftState } from "./types.ts";

/**
 * Route redirection descriptor for role-based navigation guards
 */
export interface RoleRouteRedirection {
  targetPath: string;
  notificationMessage: string;
  isAuthorizedForPos: boolean;
}

/**
 * Authoritative role routing configuration for the Staff Terminal (Admin & Cashier only)
 */
export const ROLE_ROUTE_CONFIG: Record<DbUserRole, RoleRouteRedirection> = {
  cashier: {
    targetPath: "/staff/pos",
    notificationMessage: "Authorized access.",
    isAuthorizedForPos: true,
  },
  admin: {
    targetPath: "/staff/pos",
    notificationMessage: "Authorized access.",
    isAuthorizedForPos: true,
  },
};

/**
 * Authoritative navigation items for Cashier Shop Floor Portal
 */
export const STAFF_NAV_ITEMS: StaffNavItem[] = [
  {
    id: "pos",
    label: "Point of Sale",
    href: "/staff/pos",
    category: "Shop Floor Operations",
    icon: ShoppingCart,
    allowedRoles: ["cashier", "admin"],
  },
  {
    id: "compat",
    label: "MotoMatcher Search",
    href: "/staff/compat",
    category: "Shop Floor Operations",
    icon: Search,
    allowedRoles: ["cashier", "admin"],
  },
  {
    id: "history",
    label: "Purchase History",
    href: "/staff/history",
    category: "Shop Floor Operations",
    icon: History,
    allowedRoles: ["cashier", "admin"],
  },
  {
    id: "clock",
    label: "Punch Clock",
    href: "/staff/clock",
    category: "Shop Floor Operations",
    badge: {
      text: "OFF SHIFT",
      variant: "info",
    },
    icon: Clock,
    allowedRoles: ["cashier", "admin"],
  },
  {
    id: "manual",
    label: "User Manual",
    href: "/staff/manual",
    category: "Shop Floor Operations",
    icon: BookOpen,
    allowedRoles: ["cashier", "admin"],
  },
];

/**
 * Pure evaluator for navigation item visibility based on staff role
 */
export function filterNavItemsByRole(
  items: StaffNavItem[],
  role: string | undefined
): StaffNavItem[] {
  if (!role) return items;
  const normalizedRole = role.toLowerCase() as DbUserRole;
  return items.filter((item) => {
    if (!item.allowedRoles || item.allowedRoles.length === 0) return true;
    return item.allowedRoles.includes(normalizedRole);
  });
}

/**
 * Determines primary route and notification message for non-authorized roles
 */
export function getRolePrimaryRoute(role: string | undefined): RoleRouteRedirection {
  if (!role) {
    return {
      targetPath: "/staff/clock",
      notificationMessage: "Redirected: Please select your active staff profile.",
      isAuthorizedForPos: false,
    };
  }

  const normalized = role.toLowerCase() as DbUserRole;
  return (
    ROLE_ROUTE_CONFIG[normalized] || {
      targetPath: "/staff/clock",
      notificationMessage: "Redirected: Your profile is scoped to attendance and clock tools.",
      isAuthorizedForPos: false,
    }
  );
}

/**
 * Default staff user profile displayed in sidebar footer
 */
export const DEFAULT_STAFF_USER: StaffUserProfile = {
  id: "00000000-0000-0000-0000-000000000002",
  name: "Mike Morales",
  role: "Cashier / Floor Staff",
  avatarInitials: "MM",
  email: "staff@swift.local",
};

/**
 * Default staff shift state
 */
export const DEFAULT_STAFF_SHIFT: StaffShiftState = {
  terminalId: "Terminal #01 - Shop Floor",
  employeeName: "Mike Morales",
  role: "Cashier / Floor Staff",
  initialElapsedSeconds: 0,
  isOnShift: false,
};

/**
 * Derives current view title dynamically from pathname
 */
export function getStaffViewTitle(pathname: string): string {
  if (!pathname || pathname === "/staff" || pathname === "/staff/pos") {
    return "Point of Sale";
  }

  const matchingItem = STAFF_NAV_ITEMS.find((item) => pathname.startsWith(item.href));
  return matchingItem ? matchingItem.label : "Shop Floor Terminal";
}
