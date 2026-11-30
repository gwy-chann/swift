import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

interface ModalTarget {
  name: string;
  filePath: string;
  category: 'POS' | 'Admin Inventory & Rates' | 'Admin Users & Staff';
  hasDualActions: boolean;
}

const TARGET_MODALS: ModalTarget[] = [
  // POS Modals
  {
    name: 'Cash Tender Modal',
    filePath: 'components/pos/cash-tender-modal.tsx',
    category: 'POS',
    hasDualActions: true,
  },
  {
    name: 'Customer Intake Modal',
    filePath: 'components/pos/customer-intake-modal.tsx',
    category: 'POS',
    hasDualActions: true,
  },
  {
    name: 'Manager Override Modal (POS)',
    filePath: 'components/pos/manager-override-modal.tsx',
    category: 'POS',
    hasDualActions: true,
  },
  {
    name: 'Manager Override Modal (Staff POS)',
    filePath: 'components/staff/pos/manager-override-modal.tsx',
    category: 'POS',
    hasDualActions: true,
  },
  {
    name: 'Active Shift Guard Modal',
    filePath: 'components/pos/active-shift-guard-modal.tsx',
    category: 'POS',
    hasDualActions: true,
  },
  {
    name: 'Scanner Pairing Modal',
    filePath: 'components/pos/scanner-pairing-modal.tsx',
    category: 'POS',
    hasDualActions: false,
  },
  {
    name: 'Thermal Receipt Modal',
    filePath: 'components/pos/thermal-receipt-modal.tsx',
    category: 'POS',
    hasDualActions: true,
  },
  {
    name: 'Manual SKU Modal',
    filePath: 'components/pos/scanner/manual-sku-modal.tsx',
    category: 'POS',
    hasDualActions: true,
  },
  {
    name: 'Unauthorized Role Modal',
    filePath: 'components/pos/unauthorized-role-modal.tsx',
    category: 'POS',
    hasDualActions: false,
  },

  // Admin Inventory & Rates Modals
  {
    name: 'Product Registration Modal',
    filePath: 'components/admin/inventory/product-registration-modal.tsx',
    category: 'Admin Inventory & Rates',
    hasDualActions: true,
  },
  {
    name: 'Product Edit Modal',
    filePath: 'components/admin/inventory/product-edit-modal.tsx',
    category: 'Admin Inventory & Rates',
    hasDualActions: true,
  },
  {
    name: 'Stock Adjustment Modal',
    filePath: 'components/admin/inventory/stock-adjustment-modal.tsx',
    category: 'Admin Inventory & Rates',
    hasDualActions: true,
  },
  {
    name: 'New Service Modal',
    filePath: 'components/admin/rates/new-service-modal.tsx',
    category: 'Admin Inventory & Rates',
    hasDualActions: true,
  },
  {
    name: 'Edit Service Modal',
    filePath: 'components/admin/rates/edit-service-modal.tsx',
    category: 'Admin Inventory & Rates',
    hasDualActions: true,
  },

  // Admin Users & Staff Modals
  {
    name: 'Add Staff Modal',
    filePath: 'components/admin/users/add-staff-modal.tsx',
    category: 'Admin Users & Staff',
    hasDualActions: true,
  },
  {
    name: 'Edit Staff Modal',
    filePath: 'components/admin/users/edit-staff-modal.tsx',
    category: 'Admin Users & Staff',
    hasDualActions: true,
  },
  {
    name: 'Reset Credentials Modal',
    filePath: 'components/admin/users/reset-credentials-modal.tsx',
    category: 'Admin Users & Staff',
    hasDualActions: true,
  },
  {
    name: 'Admin Switch Modal',
    filePath: 'components/staff/admin-switch-modal.tsx',
    category: 'Admin Users & Staff',
    hasDualActions: true,
  },
  {
    name: 'Terminal Enrollment Modal',
    filePath: 'components/staff/clock/terminal-enrollment-modal.tsx',
    category: 'Admin Users & Staff',
    hasDualActions: true,
  },
  {
    name: 'Staff PIN Modal',
    filePath: 'components/staff/clock/staff-pin-modal.tsx',
    category: 'Admin Users & Staff',
    hasDualActions: true,
  },
];

describe('Modal Clean Header & Action Button Expansion (SIAA-119)', () => {
  it('covers all 20 scoped modal components', () => {
    assert.strictEqual(TARGET_MODALS.length, 20);
    for (const target of TARGET_MODALS) {
      const fullPath = path.resolve(process.cwd(), target.filePath);
      assert.ok(fs.existsSync(fullPath), `Modal file missing: ${target.filePath}`);
    }
  });

  for (const target of TARGET_MODALS) {
    describe(`${target.category}: ${target.name} (${target.filePath})`, () => {
      const content = fs.readFileSync(path.resolve(process.cwd(), target.filePath), 'utf8');

      it('does NOT contain decorative icon badges or circular containers in the modal header', () => {
        // Find header region (typically from Modal Header comment or within first 20 lines of header div)
        const headerMatch = content.match(
          /(?:Header[\s\S]*?)?<div[^>]*className="[^"]*(?:border-b|p-4|px-6)[^"]*"[^>]*>([\s\S]*?)<\/div>/i
        );
        if (headerMatch) {
          const headerHtml = headerMatch[1];
          // Check for circular/rounded badge divs like w-8 h-8 rounded-lg, p-2 rounded-lg bg-primary
          const hasBadgeContainer =
            /<div[^>]*className="[^"]*(?:w-[89]|h-[89]|p-2\.?5?)[^"]*rounded-[^"]*(?:bg-|text-)[^"]*"[^>]*>[\s\S]*?<\w+Icon|<Plus\b|<Wrench\b|<Package\b|<SlidersHorizontal\b|<UserPlus\b|<UserCheck\b|<Smartphone\b|<KeyRound\b|<Laptop\b|<Banknote\b|<Clock\b|<ShieldAlert\b|<ShieldCheck\b/i.test(
              headerHtml
            );
          assert.strictEqual(
            hasBadgeContainer,
            false,
            `${target.name} should NOT contain an icon badge in the modal header`
          );
        }
      });

      if (target.hasDualActions) {
        it('expands footer action buttons to equal width (grid-cols-2 or equal flex-1)', () => {
          const hasEqualWidthFooter =
            /grid\s+grid-cols-2\s+gap-3/i.test(content) ||
            /flex\s+items-center\s+gap-3.*w-full/i.test(content) ||
            /flex-1.*flex-1/i.test(content);
          assert.ok(
            hasEqualWidthFooter,
            `${target.name} footer action buttons must expand to equal 50/50 width`
          );
        });
      }

      it('does NOT render embedded action icons in primary submit or cancel buttons', () => {
        // Check for common embedded action button icons: <Plus className, <Check className, <Save className, <Wrench, <Printer
        const footerMatch = content.match(
          /(?:Footer|Actions)[\s\S]*?(<div[^>]*className="[^"]*(?:border-t|pt-)[^"]*"[\s\S]*?<\/div>)/i
        );
        if (footerMatch) {
          const footerHtml = footerMatch[1];
          const hasEmbeddedButtonIcon =
            /<button[^>]*>[\s\S]*?(?:<Plus\b|<Wrench\b|<Save\b|<Check\b|<CheckCircle2\b|<ShieldCheck\b|<Printer\b|<ArrowRight\b|<ArrowLeft\b|<KeyRound\b)[\s\S]*?<\/button>/i.test(
              footerHtml
            );
          assert.strictEqual(
            hasEmbeddedButtonIcon,
            false,
            `${target.name} footer action buttons must be text-only with no embedded action icons`
          );
        }
      });

      it('provides comfortable touch target height (minimum py-2.5 or h-10)', () => {
        const hasComfortableTouchTarget =
          /py-2\.5|py-3|h-10|h-11|h-12/.test(content);
        assert.ok(
          hasComfortableTouchTarget,
          `${target.name} action buttons must satisfy minimum ergonomic touch target heights`
        );
      });
    });
  }
});
