# Implementation Tasks: SIAA-115 Dedicated User Manuals

**Feature**: SIAA-115 Dedicated Role-Specific User Manuals & Master Admin Manual  
**Branch**: `feat/SIAA-115-role-dedicated-user-manuals`  
**Specification**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)  
**Total Tasks**: 18 | **Completed**: 18  

---

## Phase 1: Specification & Design Artifacts (Unit 1)

- [x] **Task 1.1**: Bootstrap all 8 canonical SpecKit artifacts under `specs/115-role-dedicated-user-manuals/` (`spec.md`, `research.md`, `data-model.md`, `contracts/manual.contract.ts`, `checklists/requirements.md`, `plan.md`, `quickstart.md`, `tasks.md`).
- [x] **Task 1.2**: Commit Unit 1 following atomic commit conventions with mandatory Jira key `[SIAA-115]`.

---

## Phase 2: Domain Models, Contracts, Data & Unit Tests (Unit 2)

- [x] **Task 2.1**: Create `lib/manual/types.ts` defining `ManualRole`, `ManualProcedure`, `ManualStep`, `ManualAlert`, `OnboardingTask`, `FaqItem`, and `RoleManualData`.
- [x] **Task 2.2**: Create `lib/manual/manual-data.ts` populated with comprehensive, high-quality, jargon-free procedures, tips, alerts, checklists, and FAQs for:
  - Cashier (`/staff/pos`, `/staff/clock`, `/staff/pricecheck`, `/staff/history`, cash drawer balancing)
  - Mechanic (`/staff/work-orders`, `/staff/clock`, `/staff/compat`, `/staff/search`)
  - Inventory Clerk (Receiving inbound stock, `/admin/inventory` catalog, reorder threshold alerts, `/staff/pricecheck` shelf tags, physical stock audits)
  - Store Admin (`/admin/users`, `/admin/attendance`, `/admin/rates` & `/admin/repairs`, `/admin/reports`, `/admin/logs`).
- [x] **Task 2.3**: Create `lib/manual/__tests__/manual-routing-search.test.ts` testing role-based route resolution, keyword search across titles/tags/steps, and FAQ search.
- [x] **Task 2.4**: Verify test suite passes (`npm test`).
- [x] **Task 2.5**: Commit Unit 2 following atomic commit conventions.

---

## Phase 3: Reusable Manual Components (Unit 3)

- [x] **Task 3.1**: Create `components/manual/manual-header.tsx` with role title, icon, mission statement, live search input, and print trigger button.
- [x] **Task 3.2**: Create `components/manual/procedure-card.tsx` rendering numbered step cards (1-2-3), action verb styling, route jump buttons, and visual badges (`[TIP]`, `[IMPORTANT]`, `[CAUTION]`).
- [x] **Task 3.3**: Create `components/manual/onboarding-checklist.tsx` with interactive Day-1 task completion toggles.
- [x] **Task 3.4**: Create `components/manual/faq-accordion.tsx` with accessible toggleable FAQ items.
- [x] **Task 3.5**: Create `components/manual/printable-cheat-sheet.tsx` with formatted print-friendly summary card (`@media print`).
- [x] **Task 3.6**: Create `components/manual/role-manual-view.tsx` integrating all above components into a unified role manual page.
- [x] **Task 3.7**: Commit Unit 3 following atomic commit conventions.

---

## Phase 4: Routes, Gateway Redirection & Admin Hub (Unit 4)

- [x] **Task 4.1**: Create `app/(manual)/manual/layout.tsx` providing clean standalone header, breadcrumb/back navigation, and theme toggle.
- [x] **Task 4.2**: Create `app/(manual)/manual/page.tsx` serving as the intelligent role auto-redirection gateway (reading server cookies/client role) with a role directory card selector fallback.
- [x] **Task 4.3**: Create `app/(manual)/manual/cashier/page.tsx` rendering dedicated Cashier manual.
- [x] **Task 4.4**: Create `app/(manual)/manual/mechanic/page.tsx` rendering dedicated Mechanic manual.
- [x] **Task 4.5**: Create `app/(manual)/manual/inventory/page.tsx` rendering dedicated Inventory Clerk manual.
- [x] **Task 4.6**: Create `components/manual/admin-master-view.tsx` and `app/admin/manual/page.tsx` with tabbed navigation (`[Admin Governance]`, `[Cashier]`, `[Mechanic]`, `[Inventory]`, `[All Unified]`).
- [x] **Task 4.7**: Commit Unit 4 following atomic commit conventions.

---

## Phase 5: Navigation & Header Integration (Unit 5)

- [x] **Task 5.1**: Update `lib/admin/navigation.ts` adding "User Manual" (`/admin/manual`) with `HelpCircle` / `BookOpen` icon to `ADMIN_NAV_ITEMS`.
- [x] **Task 5.2**: Update `components/admin/admin-topbar.tsx` adding quick-access Help icon linking to `/admin/manual`.
- [x] **Task 5.3**: Update `lib/staff/navigation.ts` adding "User Manual" (`/manual`) with `HelpCircle` / `BookOpen` icon to `STAFF_NAV_ITEMS`.
- [x] **Task 5.4**: Update `components/staff/staff-topbar.tsx` adding quick-access Help icon linking to `/manual`.
- [x] **Task 5.5**: Commit Unit 5 following atomic commit conventions.

---

## Phase 6: Verification, Convergence & PR (Unit 6)

- [x] **Task 6.1**: Run `npm test` verifying all test suites pass.
- [x] **Task 6.2**: Run `npx tsc --noEmit` confirming strict TypeScript type safety.
- [x] **Task 6.3**: Run `npm run lint` confirming ESLint passes.
- [x] **Task 6.4**: Run `graphify . --update` to maintain knowledge graph.
- [x] **Task 6.5**: Update `tasks.md` marking all tasks completed.
- [x] **Task 6.6**: Commit Unit 6 and create Pull Request via `gh pr create` linked to Jira SIAA-115.
