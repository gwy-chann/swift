export type DbUserRole = 'admin' | 'cashier';

export type UserRole = 'Admin' | 'Cashier';

export function mapDbRoleToDisplay(role: string): UserRole {
  return role?.toLowerCase() === 'admin' ? 'Admin' : 'Cashier';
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
