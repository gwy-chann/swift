import { z } from 'zod';

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const StaffKioskProfileSchema = z.object({
  id: z.string().regex(uuidRegex, 'Invalid employee profile ID'),
  name: z.string().min(1),
  email: z.string().email(),
  role: z.enum(['admin', 'cashier', 'mechanic', 'inventory_clerk', 'staff']),
  roleDisplay: z.string(),
  avatarInitials: z.string(),
  pin: z.string().optional(),
});

export type StaffKioskProfileContract = z.infer<typeof StaffKioskProfileSchema>;

export const FetchStaffShiftResultSchema = z.object({
  success: z.boolean(),
  shift: z.any().nullable().optional(),
  profile: StaffKioskProfileSchema.optional(),
  error: z.string().optional(),
});

export type FetchStaffShiftResultContract = z.infer<typeof FetchStaffShiftResultSchema>;
