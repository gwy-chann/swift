export type DbUserRole = 'admin' | 'staff' | 'cashier' | 'mechanic' | 'inventory_clerk';

export type UserRole = 'Admin' | 'Cashier' | 'Mechanic' | 'Staff' | 'Inventory Clerk';

export function mapDbRoleToDisplay(role: DbUserRole): UserRole {
  switch (role) {
    case 'admin':
      return 'Admin';
    case 'cashier':
      return 'Cashier';
    case 'mechanic':
      return 'Mechanic';
    case 'inventory_clerk':
      return 'Inventory Clerk';
    case 'staff':
    default:
      return 'Staff';
  }
}

export interface UserSession {
  id: number | string;
  name: string;
  email: string;
  role: UserRole;
  status: 'Active' | 'Inactive' | 'Suspended';
  permissions?: string;
}

export interface UserProfileRecord {
  id: string;
  email: string;
  fullName: string | null;
  role: DbUserRole;
  status: 'Active' | 'Inactive' | 'Suspended';
  createdAt: string;
  updatedAt: string;
}
