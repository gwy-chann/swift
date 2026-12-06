import { z } from 'zod';
import type { DbUserRole, UserRole } from '../types/auth.ts';

export const DbUserRoleSchema = z.enum([
  'admin',
  'staff',
  'cashier',
  'mechanic',
  'inventory_clerk',
]);

export const ProvisionStaffUserSchema = z.object({
  email: z.string().trim().email('Invalid email address format'),
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters'),
  employeeId: z.string().trim().optional(),
  role: DbUserRoleSchema,
  password: z.string().min(6, 'Password must be at least 6 characters').optional(),
});

export type ProvisionStaffUserPayload = z.infer<typeof ProvisionStaffUserSchema>;

export const UpdateStaffUserSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
  fullName: z.string().min(2, 'Full name must contain at least 2 characters').max(100).optional(),
  employeeId: z.string().trim().optional(),
  role: DbUserRoleSchema.optional(),
});

export type UpdateStaffUserPayload = z.infer<typeof UpdateStaffUserSchema>;

export const ToggleUserStatusSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
  status: z.enum(['Active', 'Inactive', 'Suspended']),
});

export type ToggleUserStatusPayload = z.infer<typeof ToggleUserStatusSchema>;

export interface StaffUserSummary {
  id: string;
  email: string;
  fullName: string;
  employeeId?: string;
  role: DbUserRole;
  roleDisplay: UserRole;
  status: 'Active' | 'Inactive' | 'Suspended';
  createdAt: string;
  updatedAt: string;
}

export interface UserActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  code?:
    | 'UNAUTHORIZED'
    | 'SELF_LOCKOUT_PREVENTED'
    | 'DUPLICATE_EMAIL'
    | 'USER_NOT_FOUND'
    | 'VALIDATION_ERROR'
    | 'DATABASE_ERROR';
}
