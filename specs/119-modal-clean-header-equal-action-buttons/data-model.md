# Data Model & Interaction Specifications: SIAA-119 Modal Clean Header & Action Button Expansion

**Feature**: SIAA-119 Modal Clean Header & Equal-Width Action Buttons  
**Date**: 2026-12-01  
**Status**: Approved  

---

## 1. Domain Entities & Interaction Models

This feature establishes the canonical structural and layout contracts for all dialog windows across SWIFT.

```mermaid
classDiagram
    class ModalHeaderContract {
        +string title
        +string? subtitle
        +boolean hasLeadingIcon: false
        +boolean hasCloseXButton: false
    }
    class ModalFooterContract {
        +string layout: "grid grid-cols-2 gap-3"
        +ActionButton cancelAction
        +ActionButton primaryAction
        +boolean hasEmbeddedIcons: false
        +string minimumTouchHeight: "40px"
    }
    class ActionButton {
        +string label
        +() => void onClick
        +string role: "secondary" | "primary"
        +boolean isSubmitting: boolean
        +boolean disabled: boolean
        +string width: "full (50% of dual container)"
    }
    ModalFooterContract *-- ActionButton: renders left and right equal-width
```

---

## 2. Component Layout Hierarchy & CSS Contracts

```mermaid
flowchart TD
    Dialog["<dialog role='dialog' aria-modal='true'>"]
    Backdrop["Backdrop Overlay (No onClick)"]
    Card["Modal Container (.rounded-xl .border .bg-bg-surface)"]
    Header["Clean Header (No Icon Badges)"]
    Title["Title (text-base / text-lg font-bold text-text-primary)"]
    Subtitle["Subtitle / Code (text-xs text-text-muted)"]
    Body["Modal Content / Scrollable Form"]
    Footer["Footer Actions (.grid .grid-cols-2 .gap-3 .w-full)"]
    CancelBtn["Cancel Button (50% width, secondary style, text only)"]
    SubmitBtn["Primary Action Button (50% width, primary accent fill, text only)"]

    Dialog --> Backdrop
    Dialog --> Card
    Card --> Header
    Header --> Title
    Header --> Subtitle
    Card --> Body
    Card --> Footer
    Footer --> CancelBtn
    Footer --> SubmitBtn
```

---

## 3. Structural Code Contract

### Standard Header Markup Contract
```tsx
{/* Canonical Header: Pure Text, Zero Decorative Icon Badges, Zero 'X' Close Buttons */}
<div className="px-6 py-4 border-b border-border bg-bg-surface flex items-center justify-between">
  <div>
    <h3 id="modal-title" className="text-base font-bold text-text-primary">
      {title}
    </h3>
    {subtitle && (
      <p className="text-xs text-text-muted mt-0.5">
        {subtitle}
      </p>
    )}
  </div>
</div>
```

### Standard Footer Action Markup Contract
```tsx
{/* Canonical Footer: 50/50 Equal-Width Grid, Left Cancel, Right Primary Action, No Icons */}
<div className="pt-4 border-t border-border grid grid-cols-2 gap-3 w-full">
  <button
    type="button"
    onClick={onClose}
    disabled={isSubmitting}
    className="w-full py-2.5 px-4 text-xs font-semibold rounded-lg border border-border bg-bg-surface hover:bg-bg-hover text-text-secondary transition-colors cursor-pointer disabled:opacity-50 text-center"
  >
    Cancel
  </button>
  <button
    type="submit"
    disabled={isSubmitting}
    className="w-full py-2.5 px-4 text-xs font-bold rounded-lg bg-primary hover:bg-primary-hover text-text-light transition-all shadow-xs cursor-pointer disabled:opacity-50 text-center"
  >
    {isSubmitting ? (
      <span className="flex items-center justify-center gap-2">
        <div className="w-3.5 h-3.5 border-2 border-text-light/30 border-t-text-light rounded-full animate-spin" />
        <span>Saving...</span>
      </span>
    ) : (
      <span>{submitLabel}</span>
    )}
  </button>
</div>
```
