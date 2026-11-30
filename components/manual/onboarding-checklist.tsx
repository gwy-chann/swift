"use client";

import React, { useState } from "react";
import type { OnboardingTask } from "@/lib/manual/types";
import { CheckCircle2, Circle, Clock, Sparkles } from "lucide-react";

interface OnboardingChecklistProps {
  tasks: OnboardingTask[];
  roleTitle: string;
}

export function OnboardingChecklist({
  tasks,
  roleTitle,
}: Readonly<OnboardingChecklistProps>) {
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());

  function toggleTask(id: string) {
    setCompletedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  const completedCount = completedIds.size;
  const totalCount = tasks.length;
  const progressPercent = Math.round((completedCount / totalCount) * 100);

  return (
    <section className="bg-bg-surface border border-border rounded-xl p-5 sm:p-6 mb-6 shadow-xs print:hidden">
      {/* Header & Progress Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-primary-light text-primary border border-primary-border">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-text-primary">
              Day-1 Onboarding Checklist ({roleTitle})
            </h2>
            <p className="text-xs text-text-secondary">
              Complete these initial tasks in under 10 minutes to verify your workstation setup.
            </p>
          </div>
        </div>

        {/* Counter Badge */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="text-xs font-bold text-text-secondary">
            {completedCount} of {totalCount} Completed
          </span>
          <span className="px-2 py-0.5 rounded text-xs font-extrabold bg-primary text-white">
            {progressPercent}%
          </span>
        </div>
      </div>

      {/* Progress Track */}
      <div className="w-full h-1.5 bg-bg-base rounded-full overflow-hidden mb-4 border border-border-subtle">
        <div
          className="h-full bg-primary transition-all duration-300 ease-out"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Task List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {tasks.map((task) => {
          const isDone = completedIds.has(task.id);
          return (
            <button
              key={task.id}
              type="button"
              onClick={() => toggleTask(task.id)}
              className={`flex items-start gap-3 p-3 rounded-lg border text-left transition-all cursor-pointer ${
                isDone
                  ? "bg-success-light/40 border-success/30 text-text-primary"
                  : "bg-bg-base/60 border-border hover:bg-bg-base text-text-primary"
              }`}
            >
              {isDone ? (
                <CheckCircle2 className="w-5 h-5 text-success shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-5 h-5 text-text-muted shrink-0 mt-0.5" />
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-xs sm:text-sm font-bold ${
                      isDone ? "line-through text-text-muted" : "text-text-primary"
                    }`}
                  >
                    {task.title}
                  </span>
                  <span className="flex items-center gap-1 text-[10px] font-medium text-text-muted shrink-0">
                    <Clock className="w-3 h-3" />
                    {task.estimatedMinutes}m
                  </span>
                </div>
                <p className="text-xs text-text-secondary mt-0.5 leading-relaxed">
                  {task.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
