import type { UserSession, DbUserRole, UserRole } from '../types/auth.ts';

export const MOCK_USERS: UserSession[] = [
  {
    id: 1,
    name: 'Carlos Rodriguez',
    email: 'admin@swift.local',
    role: 'Admin',
    status: 'Active',
    permissions: 'Full Access (All Modules)'
  },
  {
    id: 2,
    name: 'Mike Morales',
    email: 'cashier@swift.local',
    role: 'Cashier',
    status: 'Active',
    permissions: 'Fast POS, Receipt, MotoMatcher'
  }
];

export interface MockStaffUserProfile {
  id: string;
  name: string;
  email: string;
  employeeId?: string;
  role: DbUserRole;
  roleDisplay: UserRole;
  status: 'Active' | 'Inactive' | 'Suspended';
  pinCode?: string;
  password?: string;
  createdAt: string;
  updatedAt: string;
}

export const MOCK_STAFF_PROFILES: MockStaffUserProfile[] = [
  {
    id: '00000000-0000-0000-0000-000000000001',
    name: 'Carlos Rodriguez',
    email: 'admin@swift.local',
    employeeId: 'EMP-001',
    role: 'admin',
    roleDisplay: 'Admin',
    status: 'Active',
    pinCode: '8888',
    createdAt: '2026-10-01T08:00:00.000Z',
    updatedAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: '00000000-0000-0000-0000-000000000002',
    name: 'Mike Morales',
    email: 'cashier@swift.local',
    employeeId: 'EMP-002',
    role: 'cashier',
    roleDisplay: 'Cashier',
    status: 'Active',
    pinCode: '1234',
    createdAt: '2026-10-02T08:00:00.000Z',
    updatedAt: '2026-10-02T08:00:00.000Z',
  },
];
