# Data Model & Interaction Specifications: SIAA-114 Modal UX Standardization

**Feature**: SIAA-114 Modal Close UX & Backdrop Dismissal Standardization  
**Date**: 2026-11-30  
**Status**: Approved  

---

## 1. Domain Entities & Interaction Models

Although this feature is UI- and UX-focused, the standardized modal behavior forms a core domain contract for dialog interactions across SWIFT.

```mermaid
classDiagram
    class BaseModalProps {
        +boolean isOpen
        +() => void onClose
    }
    class ModalDialogState {
        +boolean isOpen
        +boolean isSubmitting
        +boolean backdropClickEnabled: false
        +boolean hasHeaderCloseButton: false
        +boolean hasFooterCancelButton: true
        +boolean escapeKeyEnabled: true
    }
    class ModalDismissEvent {
        +string trigger: "footer_cancel" | "keyboard_escape"
        +number timestamp
    }
    BaseModalProps <|-- ModalDialogState
    ModalDialogState --> ModalDismissEvent: dispatches on intentional dismiss
```

---

## 2. Interaction State Machine

```mermaid
stateDiagram-v2
    [*] --> Closed
    Closed --> Open: Trigger Action (e.g. Click Button)
    
    state Open {
        [*] --> Idle
        Idle --> Submitting: Form Submit / Confirm
        Submitting --> Idle: Validation / Network Error
        
        Idle --> IgnoringBackdrop: Backdrop Click
        IgnoringBackdrop --> Idle: Pointer Up / No State Change
        
        Idle --> Closing: Footer Cancel / Close Click
        Idle --> Closing: Escape Key Press
    }
    
    Closing --> Closed: onClose() Callback Invoked
    Submitting --> Closed: Successful Action & Auto-Close
```

---

## 3. Component Specification & Props Interface

### Standard Modal Contract

```typescript
export interface StandardModalProps {
  /** Controls visibility of the modal dialog */
  isOpen: boolean;
  /** Invoked when user intentionally requests dismissal via footer button or Escape key */
  onClose: () => void;
  /** Optional submission or processing state which disables dismiss actions */
  isSubmitting?: boolean;
}
```

### Standard Structural Markup Hierarchy

```tsx
<dialog
  open={isOpen}
  aria-modal="true"
  aria-labelledby="[modal-title-id]"
  className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-transparent w-full h-full max-w-none max-h-none border-none outline-none m-0 overflow-y-auto"
>
  {/* Non-dismissible visual backdrop */}
  <div
    className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity animate-fadeIn"
    aria-hidden="true"
    /* NOTE: NO onClick HANDLER - Backdrop clicking is intentionally disabled */
  />

  {/* Modal Dialog Card Container */}
  <div className="relative w-full max-w-[...] bg-bg-surface border border-border rounded-xl shadow-2xl overflow-hidden flex flex-col z-10">
    {/* Header: Title, Icon, Subtitle ONLY - NO 'X' button */}
    <div className="px-6 py-4 border-b border-border flex items-center justify-between shrink-0 bg-bg-surface">
      <div className="flex items-center gap-3">
        {/* Modal Icon & Titles */}
      </div>
    </div>

    {/* Body / Content / Form */}
    <div className="p-6 overflow-y-auto">
      {/* Inputs / Tables / Content */}
    </div>

    {/* Footer: Single Canonical Dismissal Path */}
    <div className="px-6 py-4 border-t border-border bg-bg-surface flex items-center justify-end gap-3 shrink-0">
      <button
        type="button"
        onClick={onClose}
        disabled={isSubmitting}
        className="px-4 py-2 rounded-lg text-sm font-medium bg-bg-muted hover:bg-bg-hover text-text-secondary border border-border transition-colors"
      >
        Cancel
      </button>
      <button
        type="submit"
        disabled={isSubmitting}
        className="px-4 py-2 rounded-lg text-sm font-semibold bg-primary hover:bg-primary-hover text-text-light shadow-xs"
      >
        Save / Confirm
      </button>
    </div>
  </div>
</dialog>
```
