import { z } from 'zod';

export const vatBreakdownSchema = z.object({
  vatableSales: z.number().min(0, 'Vatable sales must be non-negative'),
  vatAmount: z.number().min(0, 'VAT amount must be non-negative'),
  taxExemptSales: z.number().min(0, 'Tax exempt sales must be non-negative'),
  vatRate: z.number().min(0).max(1).default(0.12)
});

export type VatBreakdownContract = z.infer<typeof vatBreakdownSchema>;

export const checkoutPayloadWithVatSchema = z.object({
  receiptNumber: z.string().optional(),
  cashierId: z.string().nullable().optional(),
  cashierName: z.string().min(1).default('Cashier'),
  customerName: z.string().trim().optional(),
  customerPhone: z.string().trim().optional(),
  vehicleModel: z.string().trim().optional(),
  plateNumber: z.string().trim().optional(),
  notes: z.string().trim().nullable().optional(),

  pricingMode: z.enum(['retail', 'wholesale']),
  subtotal: z.number().min(0),
  discountType: z.string().nullable().optional(),
  discountRate: z.number().min(0).max(1).default(0),
  discountAmount: z.number().min(0).default(0),
  totalDue: z.number().min(0),
  cashTendered: z.number().min(0),
  changeDue: z.number().min(0).default(0),
  paymentMethod: z.string().default('Cash'),
  
  vatableSales: z.number().min(0).optional(),
  vatAmount: z.number().min(0).optional(),
  taxExemptSales: z.number().min(0).optional()
});

export const thermalReceiptVatSchema = z.object({
  subtotal: z.number().min(0),
  discountAmount: z.number().min(0).default(0),
  vatableSales: z.number().min(0).default(0),
  vatAmount: z.number().min(0).default(0),
  taxExemptSales: z.number().min(0).default(0),
  totalDue: z.number().min(0)
});
