import { describe, it, beforeEach, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { processCheckoutAction } from '../actions.ts';
import { getSecurityAuditLogsAction, resetMemoryAuditLogs } from '../../admin/audit-actions.ts';
import { __setTestCookie, __clearTestCookies } from '../../auth/test-cookie-jar.ts';

describe('POS Discount Override & Security Audit Logging (SIAA-42 / STORY-7.5)', () => {
  beforeEach(() => {
    __clearTestCookies();
    __setTestCookie('swift-session-role', 'admin');
    resetMemoryAuditLogs();
  });

  afterEach(() => {
    __clearTestCookies();
  });

  it('records an audit log when a 20% Senior Citizen discount is applied at checkout', async () => {
    const receiptNumber = `TX-7788-${Date.now()}`;
    const payload = {
      receiptNumber,
      cashierName: 'Mike Morales',
      pricingMode: 'retail' as const,
      subtotal: 1000,
      discountType: 'senior',
      discountRate: 0.2,
      discountAmount: 200,
      totalDue: 800,
      cashTendered: 1000,
      changeDue: 200,
      paymentMethod: 'Cash',
      items: [
        {
          itemType: 'service' as const,
          itemSkuOrCode: 'SRV-OIL-01',
          itemName: 'Standard Oil & Gear Oil Change',
          unitPrice: 1000,
          quantity: 1,
          subtotal: 1000,
        },
      ],
    };

    const checkoutRes = await processCheckoutAction(payload);
    assert.equal(checkoutRes.success, true);

    const auditRes = await getSecurityAuditLogsAction({ limit: 10 });
    assert.equal(auditRes.success, true);
    assert.ok(auditRes.data);

    const discountLog = auditRes.data.find(
      (l) => l.action?.includes('Senior Citizen Discount') && l.action?.includes(receiptNumber)
    );
    assert.ok(discountLog, 'Audit log entry must be created for Senior Citizen discount checkout');
    assert.equal(discountLog.severity, 'info');
    assert.equal(discountLog.userEmail, 'Mike Morales');
    assert.ok(Math.abs(Number(discountLog.metadata?.discountRate) - 0.2) < 0.001);
    assert.deepEqual(discountLog.metadata?.discountAmount, 200);
  });

  it('records an audit log when a custom discount override is applied at checkout', async () => {
    const receiptNumber = `TX-7799-${Date.now()}`;
    const payload = {
      receiptNumber,
      cashierName: 'Jane Cashier',
      pricingMode: 'retail' as const,
      subtotal: 500,
      discountType: 'custom_override',
      discountRate: 0.15,
      discountAmount: 75,
      totalDue: 425,
      cashTendered: 500,
      changeDue: 75,
      paymentMethod: 'Cash',
      items: [
        {
          itemType: 'service' as const,
          itemSkuOrCode: 'SRV-TIRE-01',
          itemName: 'Tubeless Tire Mounting & Bead Sealing',
          unitPrice: 500,
          quantity: 1,
          subtotal: 500,
        },
      ],
    };

    const checkoutRes = await processCheckoutAction(payload);
    assert.equal(checkoutRes.success, true);

    const auditRes = await getSecurityAuditLogsAction({ limit: 10 });
    assert.equal(auditRes.success, true);
    assert.ok(auditRes.data);

    const discountLog = auditRes.data.find(
      (l) => l.action?.includes('15% Discount Override') && l.action?.includes(receiptNumber)
    );
    assert.ok(discountLog, 'Audit log entry must be created for discount override');
    assert.equal(discountLog.severity, 'info');
    assert.equal(discountLog.userEmail, 'Jane Cashier');
  });

  it('does NOT create a discount audit log when checkout has zero discount', async () => {
    const receiptNumber = `TX-7700-${Date.now()}`;
    const payload = {
      receiptNumber,
      cashierName: 'Mike Morales',
      pricingMode: 'retail' as const,
      subtotal: 300,
      discountType: 'none',
      discountRate: 0,
      discountAmount: 0,
      totalDue: 300,
      cashTendered: 300,
      changeDue: 0,
      paymentMethod: 'Cash',
      items: [
        {
          itemType: 'service' as const,
          itemSkuOrCode: 'SRV-OIL-01',
          itemName: 'Standard Oil & Gear Oil Change',
          unitPrice: 300,
          quantity: 1,
          subtotal: 300,
        },
      ],
    };

    const checkoutRes = await processCheckoutAction(payload);
    assert.equal(checkoutRes.success, true);

    const auditRes = await getSecurityAuditLogsAction({ limit: 10 });
    assert.equal(auditRes.success, true);

    const discountLog = auditRes.data?.find((l) => l.action.includes(receiptNumber));
    assert.equal(discountLog, undefined, 'Zero discount transaction should not create discount override audit log');
  });

  after(async () => {
    try {
      const { createAdminClient } = await import('../../supabase/server.ts');
      const supabase = createAdminClient();
      const { data: testTxs } = await supabase
        .from('transactions')
        .select('id')
        .like('receipt_number', 'TX-77%');
      if (testTxs && testTxs.length > 0) {
        const ids = testTxs.map(t => t.id);
        await supabase.from('transaction_items').delete().in('transaction_id', ids);
        await supabase.from('transactions').delete().in('id', ids);
      }
      await supabase.from('stock_adjustment_logs').delete().like('reason', 'POS Sale Receipt: TX-77%');
    } catch {}
  });
});
