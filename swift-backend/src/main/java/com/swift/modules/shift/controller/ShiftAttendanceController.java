package com.swift.modules.shift.controller;

import com.swift.modules.auth.security.SwiftUserPrincipal;
import com.swift.modules.shift.dto.*;
import com.swift.modules.shift.model.StaffShift;
import com.swift.modules.shift.repository.StaffShiftRepository;
import com.swift.modules.shift.service.ShiftAttendanceService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

@RestController
@Tag(name = "Shift Attendance & Digital Punch Clock", description = "Endpoints for employee punch clock lifecycle, break toggling, rehydration, and timesheets")
public class ShiftAttendanceController {

    private final ShiftAttendanceService shiftAttendanceService;
    private final StaffShiftRepository shiftRepository;

    public ShiftAttendanceController(ShiftAttendanceService shiftAttendanceService,
                                     StaffShiftRepository shiftRepository) {
        this.shiftAttendanceService = shiftAttendanceService;
        this.shiftRepository = shiftRepository;
    }

    @PostMapping("/api/v1/shifts/clock-in")
    @Operation(summary = "Atomically clock in for a work shift at the floor terminal")
    public ResponseEntity<ShiftResponse> clockIn(@Valid @RequestBody ClockInRequest request,
                                                 Authentication authentication) {
        assertSelfOrAdmin(authentication, request.staffId());
        ShiftResponse response = shiftAttendanceService.clockIn(request);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/api/v1/shifts/clock-out")
    @Operation(summary = "Clock out and finalize an active shift with calculated duration")
    public ResponseEntity<ShiftResponse> clockOut(@Valid @RequestBody ClockOutRequest request,
                                                  Authentication authentication) {
        assertShiftAccess(authentication, request.shiftId(), request.staffId());
        ShiftResponse response = shiftAttendanceService.clockOut(request);
        return ResponseEntity.ok(response);
    }

    @PostMapping("/api/v1/shifts/toggle-break")
    @Operation(summary = "Toggle meal / rest break interval between on_shift and break")
    public ResponseEntity<ShiftResponse> toggleBreak(@Valid @RequestBody ToggleBreakRequest request,
                                                     Authentication authentication) {
        assertShiftAccess(authentication, request.shiftId(), request.staffId());
        ShiftResponse response = shiftAttendanceService.toggleBreak(request);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/api/v1/shifts/active/{staffId}")
    @Operation(summary = "Rehydrate active shift and dynamically calculated duration surviving browser reloads")
    public ResponseEntity<ActiveShiftResponse> getActiveShift(@PathVariable UUID staffId,
                                                              Authentication authentication) {
        assertSelfOrAdmin(authentication, staffId);
        ActiveShiftResponse response = shiftAttendanceService.getActiveShift(staffId);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/api/v1/staff/attendance-history")
    @Operation(summary = "Query paginated employee shift attendance timesheet history with date range filtering")
    public ResponseEntity<AttendanceHistoryResponse> getAttendanceHistory(
        @RequestParam(required = false) UUID staffId,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "20") int size,
        Authentication authentication
    ) {
        UUID effectiveStaffId = resolveAuthorizedStaffId(authentication, staffId);
        AttendanceHistoryResponse response = shiftAttendanceService.getAttendanceHistory(
            effectiveStaffId, startDate, endDate, page, size
        );
        return ResponseEntity.ok(response);
    }

    private boolean isAdmin(Authentication authentication) {
        if (authentication == null) {
            return false;
        }
        return authentication.getAuthorities().stream()
            .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }

    private UUID extractPrincipalId(Authentication authentication) {
        if (authentication != null && authentication.getPrincipal() instanceof SwiftUserPrincipal principal && principal.getId() != null) {
            return principal.getId();
        }
        throw new AccessDeniedException("Unable to verify authenticated staff identity for shift operation");
    }

    private void assertSelfOrAdmin(Authentication authentication, UUID targetStaffId) {
        if (isAdmin(authentication)) {
            return;
        }
        UUID callerId = extractPrincipalId(authentication);
        if (targetStaffId == null || !callerId.equals(targetStaffId)) {
            throw new AccessDeniedException("Staff members may only access or modify their own shift records");
        }
    }

    private void assertShiftAccess(Authentication authentication, UUID shiftId, UUID requestedStaffId) {
        if (isAdmin(authentication)) {
            return;
        }
        UUID callerId = extractPrincipalId(authentication);
        if (requestedStaffId != null && !callerId.equals(requestedStaffId)) {
            throw new AccessDeniedException("Staff members may only modify their own shift records");
        }
        Optional<StaffShift> shiftOpt = shiftRepository.findById(shiftId);
        if (shiftOpt.isPresent() && !callerId.equals(shiftOpt.get().getProfileId())) {
            throw new AccessDeniedException("Staff members may only modify their own shift records");
        }
    }

    private UUID resolveAuthorizedStaffId(Authentication authentication, UUID requestedStaffId) {
        if (isAdmin(authentication)) {
            return requestedStaffId;
        }
        UUID callerId = extractPrincipalId(authentication);
        if (requestedStaffId != null && !callerId.equals(requestedStaffId)) {
            throw new AccessDeniedException("Staff members may only view their own attendance history");
        }
        return callerId;
    }
}
