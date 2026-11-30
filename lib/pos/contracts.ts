import { z } from 'zod';
import { calculateVatBreakdown } from './cash-tender.ts';
import type {
  CheckoutPayload,
  DbTransaction,
  ThermalReceiptData
} from '../types/transaction.ts';

export const checkoutItemSchema = z.object({
  itemType: z.enum(['part', 'service']),
  itemSkuOrCode: z.string().min(1, 'Item SKU or code is required'),
  itemName: z.string().min(1, 'Item name is required'),
  unitPrice: z.number().min(0, 'Unit price must be non-negative'),
  quantity: z.number().int().positive('Quantity must be a positive integer'),
  subtotal: z.number().min(0, 'Subtotal must be non-negative'),
  shelfLocation: z.string().nullable().optional(),
  bay: z.string().nullable().optional()
});

export const checkoutPayloadSchema = z.object({
  receiptNumber: z.string().optional(),
  cashierId: z.string().nullable().optional(),
  cashierName: z.string().min(1).default('Cashier'),
  customerName: z.string().trim().optional(),
  customerPhone: z.string().trim().optional(),
  vehicleModel: z.string().trim().optional(),
  plateNumber: z.string().trim().optional(),
  notes: z.string().trim().nullable().optional(),

  pricingMode: z.enum(['retail', 'wholesale']),
  subtotal: z.number().min(0, 'Subtotal must be non-negative'),
  discountType: z.string().nullable().optional(),
  discountRate: z.number().min(0).max(1).default(0),
  discountAmount: z.number().min(0).default(0),
  totalDue: z.number().min(0, 'Total due must be non-negative'),
  cashTendered: z.number().min(0, 'Cash tendered must be non-negative'),
  changeDue: z.number().min(0).default(0),
  paymentMethod: z.string().default('Cash'),
  vatableSales: z.number().min(0).optional(),
  vatAmount: z.number().min(0).optional(),
  taxExemptSales: z.number().min(0).optional(),
  items: z.array(checkoutItemSchema).min(1, 'At least one line item is required')
});

export function validateCheckoutPayload(payload: unknown): {
  success: boolean;
  data?: CheckoutPayload;
  error?: string;
} {
  const result = checkoutPayloadSchema.safeParse(payload);
  if (!result.success) {
    const errorMsg = result.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join(', ');
    return { success: false, error: errorMsg };
  }

  return { success: true, data: result.data as unknown as CheckoutPayload };
}

export const thermalReceiptItemSchema = z.object({
  id: z.string(),
  itemType: z.enum(['part', 'service']),
  skuOrCode: z.string(),
  name: z.string(),
  unitPrice: z.number().min(0),
  quantity: z.number().int().positive(),
  subtotal: z.number().min(0),
  shelfLocation: z.string().nullable().optional(),
  bay: z.string().nullable().optional(),
  duration: z.string().nullable().optional()
});

export const thermalReceiptDataSchema = z.object({
  id: z.string(),
  receiptNumber: z.string().min(1),
  timestamp: z.string(),
  cashierName: z.string(),
  pricingMode: z.enum(['retail', 'wholesale']),
  items: z.array(thermalReceiptItemSchema).min(1),
  technicianNotes: z.string().nullable().optional(),
  subtotal: z.number().min(0),
  discountType: z.string().nullable().optional(),
  discountRate: z.number().min(0).max(1),
  discountAmount: z.number().min(0),
  totalDue: z.number().min(0),
  cashTendered: z.number().min(0),
  changeDue: z.number().min(0),
  paymentMethod: z.string(),
  vatableSales: z.number().min(0).optional(),
  vatAmount: z.number().min(0).optional(),
  taxExemptSales: z.number().min(0).optional()
});

export function validateThermalReceiptData(data: unknown): {
  success: boolean;
  error?: string;
} {
  const result = thermalReceiptDataSchema.safeParse(data);
  if (!result.success) {
    const errorMsg = result.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join(', ');
    return { success: false, error: errorMsg };
  }
  return { success: true };
}

/**
 * Normalizes a database transaction into the standardized ThermalReceiptData structure.
 */
export function mapDbTransactionToThermalReceipt(t: DbTransaction): ThermalReceiptData {
  const vatBreakdown =
    t.vatable_sales !== undefined && t.vat_amount !== undefined
      ? {
          vatableSales: t.vatable_sales,
          vatAmount: t.vat_amount,
          taxExemptSales: t.tax_exempt_sales ?? 0,
        }
      : calculateVatBreakdown(t.total_due, t.discount_type);

  return {
    id: t.id || t.receipt_number,
    receiptNumber: t.receipt_number,
    timestamp: t.created_at || new Date().toISOString(),
    cashierName: t.cashier_name,
    pricingMode: t.pricing_mode,
    subtotal: t.subtotal,
    discountType: t.discount_type,
    discountRate: t.discount_rate,
    discountAmount: t.discount_amount,
    vatableSales: vatBreakdown.vatableSales,
    vatAmount: vatBreakdown.vatAmount,
    taxExemptSales: vatBreakdown.taxExemptSales,
    totalDue: t.total_due,
    cashTendered: t.cash_tendered,
    changeDue: t.change_due,
    paymentMethod: t.payment_method,
    technicianNotes: t.technician_notes || null,
    items: (t.items || []).map((item, idx) => ({
      id: item.id || `item-${idx}`,
      itemType: item.item_type,
      skuOrCode: item.item_sku_or_code,
      name: item.item_name,
      unitPrice: item.unit_price,
      quantity: item.quantity,
      subtotal: item.subtotal,
      shelfLocation: item.shelf_location,
      bay: item.bay,
      duration: item.item_type === 'service' ? '15m' : undefined
    }))
  };
}


