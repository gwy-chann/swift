import { z } from 'zod';
import { SAFE_DESCRIPTION_REGEX } from '../utils/input-sanitization.ts';
import type { LaborService } from '../types/service.ts';

export const CUSTOM_LABOR_BAYS = [
  'Bay 1 / Quick Bay',
  'Bay 2 / Scooter Bay',
  'Bay 3 / Mechanical Bay',
  'Bay 4 / Heavy Repair'
] as const;

export const customLaborInputSchema = z
  .object({
    description: z
      .string()
      .trim()
      .min(2, 'Please enter a job description (at least 2 characters).')
      .max(120, 'Job description must be 120 characters or fewer.')
      .regex(
        SAFE_DESCRIPTION_REGEX,
        'Job description must not contain special characters.'
      ),
    bay: z.string().trim().min(1, 'Please select a repair bay.'),
    isFree: z.boolean(),
    price: z.number().min(0, 'Price must be ₱0.00 or greater.').optional()
  })
  .superRefine((data, ctx) => {
    if (!data.isFree) {
      if (
        typeof data.price !== 'number' ||
        !Number.isFinite(data.price) ||
        data.price <= 0
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['price'],
          message: 'Please enter a valid labor price greater than ₱0.00, or mark the service as Free.'
        });
      }
    }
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
 * Validates custom labor inputs and builds a client-priced LaborService
 * line item (either Free at ₱0.00 or a manually entered price).
 */
export function buildCustomLaborService(
  input: CustomLaborInput
): BuildCustomLaborResult {
  const parsed = customLaborInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message || 'Invalid custom labor entry.'
    };
  }

  const { description, bay, isFree, price } = parsed.data;
  const finalRate = isFree ? 0 : Math.round((price ?? 0) * 100) / 100;

  const service: LaborService = {
    code: generateCustomLaborCode(),
    name: description,
    bay,
    rate: finalRate,
    duration: 'Custom',
    description: isFree
      ? 'Custom Labor — Free of Charge'
      : `Custom Labor — Manual Price (₱${finalRate.toFixed(2)})`,
    active: true
  };

  return {
    success: true,
    service
  };
}
