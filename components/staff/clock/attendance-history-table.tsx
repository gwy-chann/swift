"use client";

import React, { useState, useMemo, useCallback } from "react";
import { Calendar, ChevronDown, ChevronRight, Clock } from "lucide-react";
import { usePunchStore } from "@/lib/store/punch-store";
import type { PunchLog } from "@/lib/types/logs";
import { TablePagination, usePagination } from "@/components/common/table-pagination";
import {
  groupAttendanceLogsByDay,
  filterUserAttendanceLogs,
} from "@/lib/staff/attendance-history-utils";

export interface AttendanceHistoryTableProps {
  initialLogs?: PunchLog[];
  title?: string;
  terminalLabel?: string;
}

function getStatusBadgeClass(status: string): string {
  const normalized = status.toLowerCase();
  if (normalized === "on shift" || normalized === "on_shift") {
    return "bg-success-light text-success border border-success/20";
  }
  if (normalized === "break") {
    return "bg-accent-light text-accent border border-accent/20";
  }
  return "bg-bg-muted text-text-secondary border border-border";
}

export function AttendanceHistoryTable({
  initialLogs,
  title = "My Attendance & Shift Log History",
  terminalLabel = "Terminal #01",
}: Readonly<AttendanceHistoryTableProps>) {
  const {
    punchLogs: storeLogs,
    isShiftActive,
    activeShiftId,
    formattedTimer,
    shiftSeconds,
    currentStaff,
    currentProfileId,
  } = usePunchStore();

  const [expandedDates, setExpandedDates] = useState<Set<string>>(() => new Set());

  const toggleDate = useCallback((date: string) => {
    setExpandedDates((prev) => {
      const next = new Set(prev);
      if (next.has(date)) {
        next.delete(date);
      } else {
        next.add(date);
      }
      return next;
    });
  }, []);

  const dailyRecords = useMemo(() => {
    const raw = storeLogs.length > 0 ? storeLogs : (initialLogs ?? []);
    const filtered = filterUserAttendanceLogs(raw, currentStaff, currentProfileId);
    return groupAttendanceLogsByDay(filtered, {
      isShiftActive,
      activeShiftId,
      formattedTimer,
      activeShiftSeconds: shiftSeconds,
      currentStaff,
    });
  }, [storeLogs, initialLogs, currentStaff, currentProfileId, isShiftActive, activeShiftId, formattedTimer, shiftSeconds]);

  const pagination = usePagination(dailyRecords, 10);

  return (
    <div
      id="attendance-history-panel"
      className="bg-bg-surface border border-border rounded-xl shadow-xs overflow-hidden"
    >
      <div className="p-4 border-b border-border flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-primary" />
          <h4 className="text-xs font-bold text-text-primary uppercase tracking-wider">
            {title}
          </h4>
        </div>
        <span className="text-xs text-text-muted font-mono">{terminalLabel}</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-bg-base/60 text-text-muted font-bold border-b border-border">
              <th className="py-3 px-4">Date</th>
              <th className="py-3 px-4">Staff Name</th>
              <th className="py-3 px-4">Time-In</th>
              <th className="py-3 px-4">Time-Out</th>
              <th className="py-3 px-4">Shift Duration</th>
              <th className="py-3 px-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y border-border">
            {dailyRecords.length > 0 ? (
              pagination.paginatedItems.map((day) => {
                const isExpanded = expandedDates.has(day.date);
                const hasMultipleShifts = day.shifts.length > 1;

                return (
                  <React.Fragment key={day.date}>
                    <tr
                      onClick={() => {
                        if (hasMultipleShifts) {
                          toggleDate(day.date);
                        }
                      }}
                      className={`transition-colors font-medium ${
                        hasMultipleShifts ? "cursor-pointer hover:bg-bg-hover/80" : "hover:bg-bg-hover"
                      }`}
                    >
                      {/* Date & Expand toggle */}
                      <td className="py-3 px-4 text-text-primary font-bold">
                        <div className="flex items-center gap-2">
                          {hasMultipleShifts ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleDate(day.date);
                              }}
                              aria-label={isExpanded ? `Collapse ${day.date} shifts` : `Expand ${day.date} shifts`}
                              className="p-1 -ml-1 rounded text-text-muted hover:text-text-primary hover:bg-bg-muted transition-colors cursor-pointer"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5 text-primary" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </button>
                          ) : (
                            <div className="w-3.5" />
                          )}
                          <span>{day.displayDate}</span>
                          {hasMultipleShifts && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">
                              {day.shifts.length} shifts
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Staff Name */}
                      <td className="py-3 px-4 text-text-secondary">{day.staffName}</td>

                      {/* Time-In (First Clock-In) */}
                      <td className="py-3 px-4 text-text-secondary font-mono">{day.firstTimeIn}</td>

                      {/* Time-Out (Last Clock-Out or Active Shift) */}
                      <td className="py-3 px-4 font-mono">
                        {day.isActive ? (
                          <span className="text-accent font-semibold">-- Active Shift --</span>
                        ) : (
                          <span className="text-text-secondary">{day.lastTimeOut}</span>
                        )}
                      </td>

                      {/* Shift Duration (Total accumulated daily duration) */}
                      <td className="py-3 px-4 font-mono font-bold text-text-primary">
                        {day.displayTotalDuration}
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${getStatusBadgeClass(
                            day.status
                          )}`}
                        >
                          {day.status}
                        </span>
                      </td>
                    </tr>

                    {/* Expandable Session Breakdown */}
                    {isExpanded && hasMultipleShifts && (
                      <tr className="bg-bg-base/40 border-b border-border">
                        <td colSpan={6} className="p-3 sm:p-4">
                          <div className="bg-bg-surface border border-border rounded-xl p-3 sm:p-4 shadow-2xs space-y-2.5">
                            <div className="flex items-center justify-between pb-2 border-b border-border">
                              <div className="flex items-center gap-2">
                                <Clock className="w-3.5 h-3.5 text-primary" />
                                <h5 className="text-xs font-bold text-text-primary">
                                  Shift Sessions Breakdown &bull; {day.date}
                                </h5>
                              </div>
                              <span className="text-[11px] text-text-muted font-medium">
                                {day.shifts.length} recorded sessions
                              </span>
                            </div>

                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs border-collapse">
                                <thead>
                                  <tr className="text-text-muted font-bold border-b border-border/60 text-[10px] uppercase tracking-wider">
                                    <th className="py-1.5 px-3">Session</th>
                                    <th className="py-1.5 px-3">Time-In</th>
                                    <th className="py-1.5 px-3">Time-Out</th>
                                    <th className="py-1.5 px-3">Duration</th>
                                    <th className="py-1.5 px-3">Status</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-border/40">
                                  {day.shifts.map((shift, idx) => (
                                    <tr
                                      key={shift.log.id || `shift-${day.date}-${idx}`}
                                      className="hover:bg-bg-hover/40 transition-colors"
                                    >
                                      <td className="py-2 px-3 font-bold text-text-primary">
                                        Session #{idx + 1}
                                      </td>
                                      <td className="py-2 px-3 font-mono text-text-secondary">
                                        {shift.displayTimeIn}
                                      </td>
                                      <td className="py-2 px-3 font-mono">
                                        {shift.isActive ? (
                                          <span className="text-accent font-semibold">
                                            -- Active Shift --
                                          </span>
                                        ) : (
                                          <span className="text-text-secondary">
                                            {shift.displayTimeOut}
                                          </span>
                                        )}
                                      </td>
                                      <td className="py-2 px-3 font-mono font-bold text-text-primary">
                                        {shift.displayDuration}
                                      </td>
                                      <td className="py-2 px-3">
                                        <span
                                          className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold ${getStatusBadgeClass(
                                            shift.displayStatus
                                          )}`}
                                        >
                                          {shift.displayStatus}
                                        </span>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            ) : (
              <tr>
                <td colSpan={6} className="py-8 text-center text-text-muted">
                  No attendance records found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <TablePagination
        currentPage={pagination.currentPage}
        totalPages={pagination.totalPages}
        totalItems={pagination.totalItems}
        pageSize={pagination.pageSize}
        onPageChange={pagination.onPageChange}
        onPageSizeChange={pagination.onPageSizeChange}
        itemName="days"
      />
    </div>
  );
}
