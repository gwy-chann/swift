# Verification & Quickstart Guide: SIAA-126

## Automated Verification
Run inside `.worktrees/SIAA-126`:
```bash
npm test
npm run typecheck
npm run lint
```

## Manual Walkthrough

### Scenario 1: POS Custom / Diagnostic Labor Billing
1. Open `/admin/rates` and verify the **Standard Hourly Labor Rate Benchmark** is `₱450.00/hr`.
2. Open `/staff/pos` and click **Add Custom / Diagnostic Labor** in the catalog header/services section.
3. Enter `"Electrical Wiring Trace"`, select **90m (1.5h)**, choose `Bay 3 / Mechanical Bay`.
4. Confirm live quote previews **`₱675.00`** and click **Add to Cart**.
5. Verify cart shows `Electrical Wiring Trace (90m @ ₱450.00/hr)` at `₱675.00`.
6. Complete checkout and verify the thermal receipt displays the custom labor line item.

### Scenario 2: Realtime Hourly Rate Sync
1. Keep `/staff/pos` open in Tab A and `/admin/rates` open in Tab B.
2. In Tab B, update the Shop Base Hourly Rate to `₱500.00/hr` and click **Save Benchmark**.
3. In Tab A, open **Add Custom / Diagnostic Labor** and select **90m (1.5h)**.
4. Confirm live quote immediately previews **`₱750.00`** without reloading `/staff/pos`.

### Scenario 3: Admin Flat-Rate Service Benchmark Suggestion
1. On `/admin/rates`, click **+ Add Service** (or **Edit** on any existing flat-rate service).
2. Type `45m` into **Est. Duration**.
3. Confirm the banner shows `Benchmark suggestion: ₱337.50 (45m @ ₱450.00/hr)` with an **Apply** button.
4. Click **Apply** and confirm the Flat Rate field fills with `337.50` and remains editable.
