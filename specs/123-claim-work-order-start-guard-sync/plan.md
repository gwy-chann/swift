# Implementation Plan: SIAA-123 - Claiming Unassigned Job Guard, Retaining Queued Status & Admin Repairs Real-Time Sync

**Branch**: `fix/SIAA-123-claim-work-order-start-guard-sync` | **Date**: 2026-12-01 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/123-claim-work-order-start-guard-sync/spec.md`

---

## Summary

Resolve the claim failure and state inconsistency in the workshop management module by:
1. Disambiguating UUID vs order-number queries in `lib/workshop/workshop-actions.ts` with explicit logging and transparent error propagation.
2. Preserving `QUEUED` status upon claiming by defaulting `autoStart` to `false` in both server actions and client optimistic handlers.
3. Enforcing a strict server-side precondition guard preventing any work order without an assigned mechanic from entering `IN PROGRESS`.
4. Subscribing `AdminRepairsClient` to Supabase Realtime channel `operational-intelligence` and `work_orders` changes to synchronize technician assignment and status progression in real-time.
5. Expanding `safeRevalidatePaths()` to include `revalidatePath('/admin/repairs')`.

---

## Technical Context

- **Language/Version**: TypeScript 5.6+, Node.js 22+, React 19
- **Primary Dependencies**: Next.js 15 (App Router), `@supabase/supabase-js`, `lucide-react`, `tailwindcss` v4
- **Storage**: PostgreSQL (Supabase `public.work_orders`, `public.profiles`, `public.service_bays`)
- **Testing**: Node.js Native Test Runner (`node --test`), strict assertions (`node:assert/strict`)
- **Target Platform**: Desktop & Tablet Web Browsers (Chrome, Firefox, Safari, Edge)
- **Design Tokens**: SWIFT Semantic Design Tokens (`lib/tokens.ts`, `app/globals.css`, zero hardcoded hex/rgb)

---

## Constitution Check

| Principle | Status | Compliance Details |
| :--- | :--- | :--- |
| **I. Semantic Design Tokens** | **PASS** | Floor card and admin repairs components consume `bg-primary`, `bg-bg-surface`, `text-text-primary`, and semantic status tokens (`status-warning`, `status-info`). Zero hardcoded hex/RGB colors. |
| **II. Single Source of Truth** | **PASS** | Strictly aligns with `docs/features.md` workshop lifecycle and Jira SIAA-123 acceptance criteria. |
| **III. Type-Safe Data Architecture** | **PASS** | Strict TypeScript interfaces for server actions, DTOs, and Realtime event payloads. No `any` types. |
| **IV. Test-First Quality** | **PASS** | Automated unit tests covering claim status retention, unassigned start rejection guard, and realtime dispatch mapping. |
| **V. Server-First & Accessibility** | **PASS** | Server actions for mutations, semantic button actions, ARIA titles, and accessible focus states. |

---

## Project Structure

```text
swift/
├── app/
│   ├── admin/
│   │   └── repairs/
│   │       └── page.tsx                    # Server Component page passing initial items & callbacks
│   └── staff/
│       └── work-orders/
│           └── page.tsx                    # Workshop floor queue page
├── components/
│   ├── admin/
│   │   └── repairs/
│   │       ├── admin-repairs-client.tsx    # Admin client subscribing to operational-intelligence
│   │       └── repairs-kpi-summary.tsx     # KPI summary cards
│   └── staff/
│       └── workshop/
│           ├── work-order-card.tsx         # Queue item card with Claim / Start button gates
│           └── workshop-queue-client.tsx   # Floor queue client with handleClaimJob autoStart=false
├── lib/
│   ├── analytics/
│   │   └── use-executive-realtime.ts       # Central Realtime hook handling broadcast events
│   ├── services/
│   │   └── service-bay-mapper.ts           # State machine transition validator & remaining minutes
│   └── workshop/
│       ├── workshop-actions.ts             # Claim, status update, safeRevalidatePaths, start guards
│       ├── workshop-mock-data.ts           # Fallback mock data
│       └── __tests__/
│           ├── claim-and-start-guard.test.ts # Dedicated test suite for SIAA-123
│           └── status-transition.test.ts     # Updated state machine regression tests
└── specs/
    └── 123-claim-work-order-start-guard-sync/
        ├── spec.md
        ├── research.md
        ├── data-model.md
        ├── contracts/
        ├── checklists/
        ├── plan.md
        ├── quickstart.md
        └── tasks.md
```

---

## Detailed Implementation Breakdown

### 1. `lib/workshop/workshop-actions.ts`
- **Lookup Query Refactoring**:
  - In `executeDbClaimWorkOrder` and `fetchCurrentOrderStatusFromDb`:
    ```typescript
    const query = UUID_REGEX.test(orderId)
      ? baseQuery.eq('id', orderId)
      : baseQuery.eq('order_number', orderId);
    ```
  - Inspect `fetchErr` and `updateErr`; log them via `console.error` and return descriptive error messages if Supabase queries fail.
- **AutoStart Defaulting**:
  - `claimWorkOrderAction`: default `autoStart = false`. If `autoStart` is false, `nextStatus` stays `QUEUED`.
- **Start Precondition Guard**:
  - In `updateWorkshopOrderStatusAction`:
    ```typescript
    if (newStatus === 'IN PROGRESS') {
      const mechanicId = existingOrder?.mechanicId ?? dbOrder?.mechanic_id;
      if (!mechanicId || mechanicId.trim() === '') {
        return {
          success: false,
          error: 'Cannot start job: Work order must be claimed by a mechanic or assigned by an admin before starting',
        };
      }
    }
    ```
- **Cache Invalidation**:
  - In `safeRevalidatePaths()`:
    ```typescript
    revalidatePath('/staff/work-orders');
    revalidatePath('/admin');
    revalidatePath('/admin/repairs');
    ```

### 2. `components/staff/workshop/workshop-queue-client.tsx`
- In `handleClaimJob`:
  - Optimistic update keeps status as `"QUEUED"`, assigns `currentMechanicId` and `mechanicName`, and does NOT set `startedAt`.
  - Calls `claimWorkOrderAction(orderId, currentMechanicId, mechanicName, false)`.
  - When successful, updates local state with returned order data; the card automatically exposes "Start Job" button.

### 3. `components/admin/repairs/admin-repairs-client.tsx`
- Setup Supabase Realtime subscription on channel `operational-intelligence`:
  - Listen for `WORK_ORDER_ASSIGNED`: Update `item.mechanicId` and `item.mechanicName` for the corresponding order while maintaining status as `QUEUED`.
  - Listen for `WORK_ORDER_UPDATED` or `postgres_changes`: Update status (e.g., to `IN PROGRESS`), `startedAt`, or `completedAt`.
  - Recalculate summary KPIs (`queuedCount`, `inProgressCount`) dynamically when items change.

### 4. Tests
- Create `lib/workshop/__tests__/claim-and-start-guard.test.ts` verifying:
  - Claiming an unassigned work order keeps status as `QUEUED`.
  - Calling `updateWorkshopOrderStatusAction` with `IN PROGRESS` on an unassigned order fails with the exact guard message.
  - Calling `updateWorkshopOrderStatusAction` with `IN PROGRESS` on an assigned order succeeds and records `startedAt`.
  - Admin repairs realtime state updater correctly updates assigned mechanic and status.
- Update `lib/workshop/__tests__/status-transition.test.ts` to reflect the claim status retention.
