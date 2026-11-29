# Implementation Tasks: SIAA-114 Modal UX & Backdrop Dismissal Standardization

**Feature**: SIAA-114 Modal Close UX & Backdrop Dismissal Standardization  
**Branch**: `feat/SIAA-114-modal-close-ux-standardization`  
**Specification**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)  
**Total Tasks**: 24 | **Completed**: 24  

---

## Phase 1: Test Suite & Contract Definition (Unit 2)

- [x] **Task 1.1**: Create `lib/modal/__tests__/modal-standardization.test.ts` with automated structural checks validating no redundant 'X' icons, disabled backdrop clicks, footer action buttons, and Escape key listeners across all 20 target modals.
- [x] **Task 1.2**: Verify test suite fails against unmigrated components (Red phase of TDD).

---

## Phase 2: POS Modals Standardization (Unit 3)

- [x] **Task 2.1**: Update `components/pos/cash-tender-modal.tsx`: remove header X button, remove backdrop `onClick={onClose}`, remove unused X import, verify Escape key.
- [x] **Task 2.2**: Update `components/pos/customer-intake-modal.tsx`: remove header X button, remove backdrop `onClick={onClose}`, remove unused X import, verify Escape key.
- [x] **Task 2.3**: Update `components/pos/manager-override-modal.tsx`: remove header X button, verify no backdrop `onClick`, remove unused X import, verify Escape key.
- [x] **Task 2.4**: Update `components/staff/pos/manager-override-modal.tsx`: remove header X button, remove backdrop `onClick`, remove unused X import, add Escape key listener.
- [x] **Task 2.5**: Update `components/pos/active-shift-guard-modal.tsx`: remove header X button, verify no backdrop `onClick`, remove unused X import, verify Escape key.
- [x] **Task 2.6**: Update `components/pos/scanner-pairing-modal.tsx`: remove header X button, remove backdrop `onClick`, remove unused X import, verify Escape key.
- [x] **Task 2.7**: Update `components/pos/thermal-receipt-modal.tsx`: remove header X button, remove backdrop `onClick`, remove unused X import, verify Escape key.
- [x] **Task 2.8**: Update `components/pos/scanner/manual-sku-modal.tsx`: remove header `✕` button, remove backdrop `onClick={handleClose}`, verify Escape key.
- [x] **Task 2.9**: Update `components/pos/unauthorized-role-modal.tsx`: remove header X button, remove backdrop `onClick`, remove unused X import, verify Escape key.

---

## Phase 3: Admin Inventory & Rates Modals Standardization (Unit 4)

- [x] **Task 3.1**: Update `components/admin/inventory/product-registration-modal.tsx`: remove header X button, remove backdrop `onClick={onClose}`, remove unused X import, verify Escape key.
- [x] **Task 3.2**: Update `components/admin/inventory/product-edit-modal.tsx`: remove header X button, remove backdrop `onClick={onClose}`, remove unused X import, verify Escape key.
- [x] **Task 3.3**: Update `components/admin/inventory/stock-adjustment-modal.tsx`: remove header X button, remove backdrop `onClick={onClose}`, remove unused X import, verify Escape key.
- [x] **Task 3.4**: Update `components/admin/rates/new-service-modal.tsx`: remove header X button, remove backdrop `onClick={onClose}`, remove unused X import, add Escape key listener.
- [x] **Task 3.5**: Update `components/admin/rates/edit-service-modal.tsx`: remove header X button, remove backdrop `onClick={onClose}`, remove unused X import, add Escape key listener.

---

## Phase 4: Admin Users & Staff Kiosk Modals Standardization (Unit 5)

- [x] **Task 4.1**: Update `components/admin/users/add-staff-modal.tsx`: remove header X button, remove backdrop `onClick={onClose}`, remove unused X import, add Escape key listener.
- [x] **Task 4.2**: Update `components/admin/users/edit-staff-modal.tsx`: remove header X button, remove backdrop `onClick={onClose}`, remove unused X import, add Escape key listener.
- [x] **Task 4.3**: Update `components/admin/users/reset-credentials-modal.tsx`: remove header X button, remove backdrop `onClick={onClose}`, remove unused X import, add Escape key listener.
- [x] **Task 4.4**: Update `components/staff/admin-switch-modal.tsx`: remove header X button, verify no backdrop `onClick`, remove unused X import, verify Escape key.
- [x] **Task 4.5**: Update `components/staff/clock/terminal-enrollment-modal.tsx`: remove header X button, remove backdrop `onClick={onClose}`, remove unused X import, add Escape key listener and footer Cancel button.
- [x] **Task 4.6**: Update `components/staff/clock/staff-pin-modal.tsx`: remove header X button, remove backdrop `onClick={onClose}`, remove unused X import, verify Escape key.

---

## Phase 5: Verification, Convergence & PR (Unit 6)

- [x] **Task 5.1**: Run `npm test` verifying that the modal standardization test suite passes 100% (Green phase).
- [x] **Task 5.2**: Run `npx tsc --noEmit` to ensure strict TypeScript type safety with zero errors.
- [x] **Task 5.3**: Run `npm run lint` to confirm ESLint compliance.
- [x] **Task 5.4**: Run `graphify . --update` to maintain the AST knowledge graph.
- [x] **Task 5.5**: Push feature branch and create Pull Request via `gh pr create` with Jira SIAA-114 linking.
