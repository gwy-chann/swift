# Tasks: Simplify System Terminologies into Beginner-Friendly Language

**Feature**: `117-simplify-system-terminologies` | **Branch**: `feat/SIAA-117-simplify-system-terminologies` | **Spec**: [spec.md](./spec.md)

## Phase 1: Contracts & Navigation Infrastructure

- [x] **TASK-001**: Define Terminology Dictionary contract in `specs/117-simplify-system-terminologies/contracts/terminology.contract.ts` <!-- id: 1 -->
- [x] **TASK-002**: Update `STAFF_NAV_ITEMS` in `lib/staff/navigation.ts` with plain-language labels and dual-labeled names <!-- id: 2 -->
- [x] **TASK-003**: Update `getStaffViewTitle` and `ROLE_ROUTE_CONFIG` redirection messages in `lib/staff/navigation.ts` <!-- id: 3 -->

## Phase 2: Role Manuals Content Modernization

- [x] **TASK-004**: Rewrite `MANUAL_CASHIER` in `lib/manual/manual-data.ts` (Starting Drawer Money, End-of-Day Drawer Count, Safe Drop, Receipt Paper, Dual-Keyword tags) <!-- id: 4 -->
- [x] **TASK-005**: Rewrite `MANUAL_MECHANIC` in `lib/manual/manual-data.ts` (Repair Jobs, Workstation Area, Service Fee, Parts Used, Dual-Keyword tags) <!-- id: 5 -->
- [x] **TASK-006**: Rewrite `MANUAL_INVENTORY` in `lib/manual/manual-data.ts` (Part Number / SKU, Shelf & Box Location, Low Stock Warning Level, Stock Correction, Dual-Keyword tags) <!-- id: 6 -->
- [x] **TASK-007**: Rewrite `MANUAL_ADMIN` in `lib/manual/manual-data.ts` (All-in-One Manager Manual, Activity History, Staff Roles & Permissions, Dual-Keyword tags) <!-- id: 7 -->

## Phase 3: UI Component Integration & Search Accessibility

- [x] **TASK-008**: Update search input placeholder in `components/manual/manual-header.tsx` to include conversational search prompts <!-- id: 8 -->
- [x] **TASK-009**: Verify `components/manual/procedure-card.tsx` and `faq-accordion.tsx` render tags and action verbs cleanly with semantic tokens <!-- id: 9 -->

## Phase 4: Automated Testing & Verification

- [x] **TASK-010**: Update `lib/manual/__tests__/manual-routing-search.test.ts` to assert beginner terms, technical terms, dual search matches, and role routing <!-- id: 10 -->
- [x] **TASK-011**: Run test suite (`npm test`) and type check (`npx tsc --noEmit`) to verify zero regressions <!-- id: 11 -->

## Phase 5: Convergence, Quality Check & PR Delivery

- [x] **TASK-012**: Execute atomic commits following Conventional Commits format with Jira ticket key `[SIAA-117]` <!-- id: 12 -->
- [ ] **TASK-013**: Push feature branch and synthesize Pull Request via `gh pr create` <!-- id: 13 -->
