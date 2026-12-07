package com.swift.modules.analytics.controller;

import com.swift.common.security.ExportGovernanceService;
import com.swift.modules.analytics.dto.*;
import com.swift.modules.analytics.service.AnalyticsService;
import com.swift.modules.analytics.service.CsvExportService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/analytics")
@PreAuthorize("hasRole('ADMIN')")
public class AnalyticsController {

    private final AnalyticsService analyticsService;
    private final CsvExportService csvExportService;
    private final ExportGovernanceService exportGovernanceService;

    public AnalyticsController(
            AnalyticsService analyticsService,
            CsvExportService csvExportService,
            ExportGovernanceService exportGovernanceService
    ) {
        this.analyticsService = analyticsService;
        this.csvExportService = csvExportService;
        this.exportGovernanceService = exportGovernanceService;
    }

    /**
     * Aggregated Executive Dashboard telemetry endpoint dispatched concurrently
     * via Java 21 StructuredTaskScope on virtual threads.
     */
    @GetMapping({"/kpis", "/dashboard"})
    public ResponseEntity<ExecutiveDashboardResponseDto> getDashboardTelemetry(
        @RequestParam(value = "date", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @RequestParam(value = "period", required = false, defaultValue = "daily") String period
    ) {
        LocalDate queryDate = date != null ? date : LocalDate.now(ZoneOffset.UTC);
        ExecutiveDashboardResponseDto dashboard = analyticsService.getExecutiveDashboard(queryDate, period);
        return ResponseEntity.ok(dashboard);
    }

    /**
     * Rolling 7-day revenue trend split by parts counter and workshop labor.
     */
    @GetMapping("/revenue-trend")
    public ResponseEntity<WeeklyRevenueDto> getRevenueTrend(
        @RequestParam(value = "endDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate
    ) {
        LocalDate queryEndDate = endDate != null ? endDate : LocalDate.now(ZoneOffset.UTC);
        WeeklyRevenueDto trend = analyticsService.getRevenueTrend(queryEndDate);
        return ResponseEntity.ok(trend);
    }

    /**
     * Categorized P&L and COGS breakdown for a specified period (daily, weekly, monthly, annual).
     */
    @GetMapping({"/category-pnl", "/category-pnl-breakdown"})
    public ResponseEntity<CategoryPnlDto> getCategoryPnl(
        @RequestParam(value = "period", required = false, defaultValue = "daily") String period,
        @RequestParam(value = "startDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
        @RequestParam(value = "endDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate
    ) {
        CategoryPnlDto pnl = analyticsService.getCategoryPnl(period, startDate, endDate);
        return ResponseEntity.ok(pnl);
    }

    /**
     * Active workshop service bay queue and mechanic utilization status.
     */
    @GetMapping("/service-bays")
    public ResponseEntity<List<ServiceBayDisplayDto>> getServiceBays() {
        List<ServiceBayDisplayDto> bays = analyticsService.getServiceBays();
        return ResponseEntity.ok(bays);
    }

    /**
     * Updates the operational status of an active workshop repair work order.
     */
    @PatchMapping("/work-orders/{id}/status")
    public ResponseEntity<UpdateWorkOrderResponseDto> updateWorkOrderStatus(
        @PathVariable("id") String id,
        @Valid @RequestBody UpdateWorkOrderStatusRequest request
    ) {
        UpdateWorkOrderResponseDto response = analyticsService.updateWorkOrderStatus(id, request);
        if (!response.success()) {
            return ResponseEntity.badRequest().body(response);
        }
        return ResponseEntity.ok(response);
    }

    /**
     * Non-blocking streamed accounting CSV export using StreamingResponseBody.
     * Enforces ADMIN-only RBAC, date-range bounds, row ceiling, hourly rate quota,
     * formula-injection sanitization, and mandatory forensic audit logging (SIAA-144).
     */
    @GetMapping("/accounting-csv")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<StreamingResponseBody> exportAccountingCsv(
        @RequestParam(value = "period", required = false, defaultValue = "daily") String period,
        @RequestParam(value = "startDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
        @RequestParam(value = "endDate", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
        Authentication authentication,
        HttpServletRequest request
    ) {
        Map<String, Object> filters = new LinkedHashMap<>();
        filters.put("period", period);
        if (startDate != null) filters.put("start_date", startDate.toString());
        if (endDate != null) filters.put("end_date", endDate.toString());

        exportGovernanceService.validateAndConsumeQuota(
            "accounting_csv",
            authentication,
            request,
            startDate,
            endDate,
            null,
            filters
        );

        int maxRows = exportGovernanceService.getMaxRows();
        LocalDate now = LocalDate.now(ZoneOffset.UTC);
        String filename = csvExportService.generateFilename(now);
        CsvExportService.PreparedCsvExport prepared = csvExportService.prepareAccountingCsv(
            period, startDate, endDate, maxRows
        );

        Map<String, Object> dateRange = new LinkedHashMap<>();
        dateRange.put("period", period);
        dateRange.put("start_date", startDate != null ? startDate.toString() : null);
        dateRange.put("end_date", endDate != null ? endDate.toString() : null);

        exportGovernanceService.recordExportCompleted(
            "accounting_csv",
            "csv",
            authentication,
            request,
            dateRange,
            filters,
            prepared.rowCount(),
            prepared.truncated()
        );

        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
            .header(HttpHeaders.CONTENT_TYPE, "text/csv; charset=UTF-8")
            .header("X-Export-Row-Count", String.valueOf(prepared.rowCount()))
            .header("X-Export-Row-Cap", String.valueOf(maxRows))
            .header("X-Export-Truncated", String.valueOf(prepared.truncated()))
            .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
            .body(prepared.body());
    }

    /**
     * Benchmark streaming endpoint bounded by ExportGovernanceService row ceiling and hourly quota (SIAA-144).
     */
    @GetMapping("/benchmark-csv")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<StreamingResponseBody> benchmarkCsv(
        @RequestParam(value = "rows", required = false, defaultValue = "1000") int rows,
        Authentication authentication,
        HttpServletRequest request
    ) {
        Map<String, Object> filters = Map.of("requested_rows", rows);

        exportGovernanceService.validateAndConsumeQuota(
            "benchmark_csv",
            authentication,
            request,
            null,
            null,
            rows,
            filters
        );

        StreamingResponseBody responseBody = csvExportService.streamBenchmarkRows(rows);
        exportGovernanceService.recordExportCompleted(
            "benchmark_csv",
            "csv",
            authentication,
            request,
            Map.of(),
            filters,
            rows,
            false
        );

        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"benchmark_" + rows + "_rows.csv\"")
            .header(HttpHeaders.CONTENT_TYPE, "text/csv; charset=UTF-8")
            .header("X-Export-Row-Count", String.valueOf(rows))
            .header("X-Export-Row-Cap", String.valueOf(exportGovernanceService.getMaxRows()))
            .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
            .body(responseBody);
    }
}
