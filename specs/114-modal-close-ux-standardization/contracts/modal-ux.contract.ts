/**
 * Modal UX Standardization Contracts (SIAA-114)
 * Defines behavioral contracts, props constraints, and validation schemas for all modal dialogs.
 */

export interface ModalUxComplianceRecord {
  componentName: string;
  filePath: string;
  hasHeaderCloseButton: boolean;
  hasFooterCancelButton: boolean;
  hasBackdropDismissal: boolean;
  hasEscapeKeyDismissal: boolean;
}

export interface ModalDismissRules {
  /**
   * Rule 1: A modal with an explicit footer action button (Cancel/Close/Dismiss)
   * MUST NOT have an 'X' icon button in the header.
   */
  headerCloseButtonAllowed: (record: ModalUxComplianceRecord) => boolean;

  /**
   * Rule 2: Backdrop click dismissal MUST ALWAYS be false to prevent accidental dismissal.
   */
  backdropDismissalAllowed: (record: ModalUxComplianceRecord) => boolean;

  /**
   * Rule 3: Escape key dismissal MUST ALWAYS be true for WCAG 2.1 AA accessibility.
   */
  escapeKeyRequired: (record: ModalUxComplianceRecord) => boolean;
}

export const MODAL_UX_RULES: ModalDismissRules = {
  headerCloseButtonAllowed: (record) => {
    if (record.hasFooterCancelButton) {
      return false; // Forbidden when footer cancel button exists
    }
    return true;
  },
  backdropDismissalAllowed: () => false, // Always forbidden
  escapeKeyRequired: () => true // Always required for accessibility
};

/**
 * Validates a modal's compliance against SIAA-114 specifications.
 */
export function validateModalUxCompliance(record: ModalUxComplianceRecord): {
  valid: boolean;
  violations: string[];
} {
  const violations: string[] = [];

  if (record.hasFooterCancelButton && record.hasHeaderCloseButton) {
    violations.push(
      `[${record.componentName}] Violates Rule 1: Redundant 'X' close button in header while footer action button exists.`
    );
  }

  if (record.hasBackdropDismissal) {
    violations.push(
      `[${record.componentName}] Violates Rule 2: Accidental backdrop click dismissal is enabled.`
    );
  }

  if (!record.hasEscapeKeyDismissal) {
    violations.push(
      `[${record.componentName}] Violates Rule 3: Escape key dismissal is missing (WCAG AA accessibility requirement).`
    );
  }

  return {
    valid: violations.length === 0,
    violations
  };
}
