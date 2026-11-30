/**
 * SIAA-119 Modal Structural & Layout Contracts
 *
 * Defines the canonical styling tokens, CSS classes, and layout rules for
 * modal headers and equal-width footers across SWIFT.
 */

export interface ModalLayoutTokens {
  header: {
    container: string;
    title: string;
    subtitle: string;
    hasIconBadge: false;
  };
  footer: {
    containerDual: string;
    containerSingle: string;
    cancelButton: string;
    primaryButton: string;
    hasButtonIcons: false;
  };
}

export const CANONICAL_MODAL_LAYOUT: ModalLayoutTokens = {
  header: {
    container: "px-6 py-4 border-b border-border bg-bg-surface flex items-center justify-between",
    title: "text-base font-bold text-text-primary",
    subtitle: "text-xs text-text-muted mt-0.5",
    hasIconBadge: false,
  },
  footer: {
    containerDual: "pt-4 border-t border-border grid grid-cols-2 gap-3 w-full",
    containerSingle: "pt-4 border-t border-border flex w-full",
    cancelButton: "w-full py-2.5 px-4 text-xs font-semibold rounded-lg border border-border bg-bg-surface hover:bg-bg-hover text-text-secondary transition-colors cursor-pointer disabled:opacity-50 text-center",
    primaryButton: "w-full py-2.5 px-4 text-xs font-bold rounded-lg bg-primary hover:bg-primary-hover text-text-light transition-all shadow-xs cursor-pointer disabled:opacity-50 text-center",
    hasButtonIcons: false,
  },
};
