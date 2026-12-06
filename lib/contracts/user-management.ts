import { z } from 'zod';
import type { DbUserRole, UserRole } from '../types/auth.ts';

export const STAFF_NAME_REGEX = /^[A-Za-zÀ-ÿ\s]+$/;
export const STAFF_NAME_ERROR_MSG =
  'Full name must contain letters and spaces only (no numbers or special characters)';

export function formatStaffFullName(name: string): string {
  return name
    .trim()
    .replaceAll(/\s+/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

export const DbUserRoleSchema = z.enum([
  'admin',
  'cashier',
]);

export const ProvisionStaffUserSchema = z.object({
  email: z.string().trim().email('Invalid email address format'),
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(100, 'Full name must be at most 100 characters')
    .regex(STAFF_NAME_REGEX, STAFF_NAME_ERROR_MSG)
    .transform(formatStaffFullName),
  employeeId: z.string().trim().optional(),
  role: DbUserRoleSchema,
  password: z.string().min(6, 'Password must be at least 6 characters').optional(),
});

export type ProvisionStaffUserPayload = z.infer<typeof ProvisionStaffUserSchema>;

export const UpdateStaffUserSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must contain at least 2 characters')
    .max(100, 'Full name must be at most 100 characters')
    .regex(STAFF_NAME_REGEX, STAFF_NAME_ERROR_MSG)
    .transform(formatStaffFullName)
    .optional(),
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
