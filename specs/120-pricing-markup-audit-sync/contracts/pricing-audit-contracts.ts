import { z } from 'zod';

export const PricingRuleUpdatePayloadSchema = z.object({
  retailMarkup: z.number().min(0.01).max(200).optional(),
  wholesaleMarkup: z.number().min(0.01).max(200).optional(),
  aftermarketMarkup: z.number().min(0.01).max(200).optional(),
  hourlyLaborRate: z.number().min(0).optional(),
  userName: z.string().optional(),
  reason: z.string().optional()
});

export type PricingRuleUpdatePayload = z.infer<typeof PricingRuleUpdatePayloadSchema>;

export const PricingAuditLogQuerySchema = z.object({
  limit: z.number().min(1).max(200).default(50),
  category: z.enum(['ALL', 'MARKUP_RULES', 'LABOR_BENCHMARK', 'SERVICE_FLAT_RATE']).default('ALL')
});

export type PricingAuditLogQuery = z.infer<typeof PricingAuditLogQuerySchema>;
