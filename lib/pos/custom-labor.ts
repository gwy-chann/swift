import { z } from 'zod';
import { calculateProRatedLaborCharge } from '../admin/pricing-utils.ts';
import { SAFE_DESCRIPTION_REGEX } from '../utils/input-sanitization.ts';
import type { LaborService } from '../types/service.ts';

export const CUSTOM_LABOR_PRESETS = [
  { label: '15m', minutes: 15, desc: 'Quick Diagnostic' },
  { label: '30m', minutes: 30, desc: 'Standard Inspection' },
  { label: '45m', minutes: 45, desc: 'Intermediate Bay' },
  { label: '60m (1h)', minutes: 60, desc: 'Full Work Unit' },
  { label: '90m (1.5h)', minutes: 90, desc: 'Extended Overhaul' },
  { label: '120m (2h)', minutes: 120, desc: 'Major Fabrication' }
] as const;

export const CUSTOM_LABOR_BAYS = [
  'Bay 1 / Quick Bay',
  'Bay 2 / Scooter Bay',
  'Bay 3 / Mechanical Bay',
  'Bay 4 / Heavy Repair'
] as const;

export const customLaborInputSchema = z.object({
  description: z
    .string()
    .trim()
    .min(2, 'Please enter a job description (at least 2 characters).')
    .max(120, 'Job description must be 120 characters or fewer.')
    .regex(
      SAFE_DESCRIPTION_REGEX,
      'Job description must not contain special characters.'
    ),
  durationMinutes: z
    .number()
    .int('Duration must be a whole number of minutes.')
    .min(1, 'Duration must be at least 1 minute.')
    .max(1440, 'Duration cannot exceed 1440 minutes (24 hours).'),
  bay: z.string().trim().min(1, 'Please select a repair bay.')
});

export type CustomLaborInput = z.infer<typeof customLaborInputSchema>;

export interface BuildCustomLaborResult {
  success: boolean;
  service?: LaborService;
  error?: string;
}

let customLaborCounter = 0;

function generateCustomLaborCode(): string {
  customLaborCounter = (customLaborCounter + 1) % 10000;
  const ts = Date.now().toString(36).toUpperCase().slice(-5);
  const seq = customLaborCounter.toString(36).toUpperCase().padStart(2, '0');
  return `CUST-LAB-${ts}${seq}`;
}

/**
 * Validates custom/diagnostic labor billing inputs and builds a pro-rated LaborService
 * line item using the shop's active Standard Hourly Labor Rate Benchmark.
 */
export function buildCustomLaborService(
  input: CustomLaborInput,
  hourlyRate: number
): BuildCustomLaborResult {
  if (!Number.isFinite(hourlyRate) || hourlyRate <= 0) {
    return {
      success: false,
      error: 'Active shop hourly labor rate must be greater than ₱0.00.'
    };
  }

  const parsed = customLaborInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || 'Invalid custom labor entry.'
    };
  }

  const { description, durationMinutes, bay } = parsed.data;
  const proRatedFee = calculateProRatedLaborCharge(durationMinutes, hourlyRate);
  const durationLabel = `${durationMinutes}m`;

  const service: LaborService = {
    code: generateCustomLaborCode(),
    name: `${description} (${durationLabel} @ ₱${hourlyRate.toFixed(2)}/hr)`,
    bay,
    rate: proRatedFee,
    duration: durationLabel,
    description: `Custom / Diagnostic Labor — ${durationLabel} pro-rated at ₱${hourlyRate.toFixed(2)}/hr`,
    active: true
  };

  return {
    success: true,
    service
  };
}
