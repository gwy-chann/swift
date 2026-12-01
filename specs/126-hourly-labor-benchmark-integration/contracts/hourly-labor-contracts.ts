import { z } from 'zod';

export const customLaborInputSchema = z.object({
  description: z
    .string()
    .trim()
    .min(2, 'Please enter a job description (at least 2 characters).')
    .max(120, 'Job description must be 120 characters or fewer.'),
  durationMinutes: z
    .number()
    .int('Duration must be a whole number of minutes.')
    .min(1, 'Duration must be at least 1 minute.')
    .max(1440, 'Duration cannot exceed 1440 minutes (24 hours).'),
  bay: z.string().trim().min(1, 'Please select a repair bay.')
});

export type CustomLaborInput = z.infer<typeof customLaborInputSchema>;

export interface BenchmarkSuggestion {
  minutes: number;
  hourlyRate: number;
  suggestedFee: number;
  formattedDuration: string;
}
