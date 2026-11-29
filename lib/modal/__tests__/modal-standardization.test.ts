import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

interface ModalTarget {
  name: string;
  filePath: string;
  category: 'POS' | 'Admin Inventory & Rates' | 'Admin Users & Staff';
}

const TARGET_MODALS: ModalTarget[] = [
  // POS Modals
  {
    name: 'Cash Tender Modal',
    filePath: 'components/pos/cash-tender-modal.tsx',
    category: 'POS'
  },
  {
    name: 'Customer Intake Modal',
    filePath: 'components/pos/customer-intake-modal.tsx',
    category: 'POS'
  },
  {
    name: 'Manager Override Modal (POS)',
    filePath: 'components/pos/manager-override-modal.tsx',
    category: 'POS'
  },
  {
    name: 'Manager Override Modal (Staff POS)',
    filePath: 'components/staff/pos/manager-override-modal.tsx',
    category: 'POS'
  },
  {
    name: 'Active Shift Guard Modal',
    filePath: 'components/pos/active-shift-guard-modal.tsx',
    category: 'POS'
  },
  {
    name: 'Scanner Pairing Modal',
    filePath: 'components/pos/scanner-pairing-modal.tsx',
    category: 'POS'
  },
  {
    name: 'Thermal Receipt Modal',
    filePath: 'components/pos/thermal-receipt-modal.tsx',
    category: 'POS'
  },
  {
    name: 'Manual SKU Modal',
    filePath: 'components/pos/scanner/manual-sku-modal.tsx',
    category: 'POS'
  },
  {
    name: 'Unauthorized Role Modal',
    filePath: 'components/pos/unauthorized-role-modal.tsx',
    category: 'POS'
  },

  // Admin Inventory & Rates Modals
  {
    name: 'Product Registration Modal',
    filePath: 'components/admin/inventory/product-registration-modal.tsx',
    category: 'Admin Inventory & Rates'
  },
  {
    name: 'Product Edit Modal',
    filePath: 'components/admin/inventory/product-edit-modal.tsx',
    category: 'Admin Inventory & Rates'
  },
  {
    name: 'Stock Adjustment Modal',
    filePath: 'components/admin/inventory/stock-adjustment-modal.tsx',
    category: 'Admin Inventory & Rates'
  },
  {
    name: 'New Service Modal',
    filePath: 'components/admin/rates/new-service-modal.tsx',
    category: 'Admin Inventory & Rates'
  },
  {
    name: 'Edit Service Modal',
    filePath: 'components/admin/rates/edit-service-modal.tsx',
    category: 'Admin Inventory & Rates'
  },

  // Admin Users & Staff Modals
  {
    name: 'Add Staff Modal',
    filePath: 'components/admin/users/add-staff-modal.tsx',
    category: 'Admin Users & Staff'
  },
  {
    name: 'Edit Staff Modal',
    filePath: 'components/admin/users/edit-staff-modal.tsx',
    category: 'Admin Users & Staff'
  },
  {
    name: 'Reset Credentials Modal',
    filePath: 'components/admin/users/reset-credentials-modal.tsx',
    category: 'Admin Users & Staff'
  },
  {
    name: 'Admin Switch Modal',
    filePath: 'components/staff/admin-switch-modal.tsx',
    category: 'Admin Users & Staff'
  },
  {
    name: 'Terminal Enrollment Modal',
    filePath: 'components/staff/clock/terminal-enrollment-modal.tsx',
    category: 'Admin Users & Staff'
  },
  {
    name: 'Staff PIN Modal',
    filePath: 'components/staff/clock/staff-pin-modal.tsx',
    category: 'Admin Users & Staff'
  }
];

describe('Modal UX & Backdrop Dismissal Standardization (SIAA-114)', () => {
  it('covers all 20 required modals across POS, Admin Inventory/Rates, and Admin Users/Staff', () => {
    assert.strictEqual(TARGET_MODALS.length, 20);
    for (const target of TARGET_MODALS) {
      const fullPath = path.resolve(process.cwd(), target.filePath);
      assert.ok(fs.existsSync(fullPath), `Modal file missing: ${target.filePath}`);
    }
  });

  for (const target of TARGET_MODALS) {
    describe(`${target.category}: ${target.name} (${target.filePath})`, () => {
      const content = fs.readFileSync(path.resolve(process.cwd(), target.filePath), 'utf8');

      it('has an explicit action footer button (Cancel, Close, or Dismiss)', () => {
        const hasExplicitFooterButton =
          /<button[^>]*>[\s\S]*?(?:Cancel|Close|Dismiss|Return to Staff Kiosk|Back to Cart|Proceed)[\s\S]*?<\/button>/i.test(
            content
          ) ||
          /aria-label=".*(?:cancel|close|dismiss).*"/.test(content) ||
          /<button[^>]*onClick=\{.*(?:onClose|handleClose|handleDismiss|handleProceed).*\}/.test(content);
        assert.ok(
          hasExplicitFooterButton,
          `${target.name} must contain an explicit Cancel/Close/Dismiss button in footer`
        );
      });

      it('does NOT contain a redundant top-right X or ✕ close icon button in header', () => {
        // Look for buttons that contain <X or ✕ or aria-label for closing dialog
        const buttonRegex = /<button[\s\S]*?<\/button>/gi;
        const buttons = content.match(buttonRegex) || [];

        let redundantHeaderCloseFound = false;
        for (const btn of buttons) {
          // If button contains X icon or ✕ and says close/dialog/dismiss or is in header
          const hasX = /<X\b/.test(btn) || /✕/.test(btn);
          const isDismissIntent =
            /aria-label="[^"]*(?:close|dismiss)[^"]*"/i.test(btn) ||
            /onClick\s*=\s*\{.*(?:onClose|handleClose|onDismiss).*\}/.test(btn);
          const isFooterText = /(?:Cancel|Close|Dismiss|Return to Staff Kiosk)/i.test(btn);

          if (hasX && (isDismissIntent || !isFooterText)) {
            redundantHeaderCloseFound = true;
            break;
          }
        }

        assert.strictEqual(
          redundantHeaderCloseFound,
          false,
          `${target.name} should NOT have a redundant X close button in header`
        );
      });

      it('does NOT dismiss when clicking on backdrop overlay', () => {
        const lines = content.split('\n');
        let inBackdrop = false;
        let backdropHasOnClick = false;

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          if (
            line.includes('Backdrop') ||
            (line.includes('fixed inset-0') &&
              (line.includes('bg-black') || line.includes('backdrop-blur')))
          ) {
            inBackdrop = true;
          }
          if (inBackdrop) {
            if (/onClick\s*=\s*\{.*(?:onClose|handleClose|onDismiss).*\}/.test(line)) {
              backdropHasOnClick = true;
              break;
            }
            if (line.includes('/>') || line.includes('</div>')) {
              inBackdrop = false;
            }
          }
        }

        assert.strictEqual(
          backdropHasOnClick,
          false,
          `${target.name} must NOT have an onClick dismiss handler on the backdrop overlay`
        );
      });

      it('maintains keyboard accessibility with Escape key listener', () => {
        const hasEscapeListener = /e\.key\s*===\s*['"]Escape['"]|event\.key\s*===\s*['"]Escape['"]/.test(
          content
        );
        assert.ok(
          hasEscapeListener,
          `${target.name} must support Escape key listener for WCAG 2.1 AA dialog accessibility`
        );
      });
    });
  }
});
