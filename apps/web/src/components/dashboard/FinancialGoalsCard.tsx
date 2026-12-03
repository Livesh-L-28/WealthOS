'use client';

import React from 'react';
import Link from 'next/link';
import { Card, CardHeader } from '../ui/Card';
import { ChevronRight, Calendar } from 'lucide-react';

export interface GoalSummary {
  id: string;
  title: string;
  current: number;
  target: number;
  targetDate: string;
  monthly: number;
}

interface FinancialGoalsCardProps {
  goals?: GoalSummary[];
}

export function FinancialGoalsCard({ goals = [] }: FinancialGoalsCardProps) {
  return (
    <Card>
      <CardHeader
        title="Active Wealth Goals"
        subtitle="Systematic milestone progress and deadline trajectories"
        action={
          <Link
            href="/goals"
            className="text-xs font-semibold text-[#10B981] hover:text-[#059669] inline-flex items-center gap-0.5"
          >
            <span>View All</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        }
      />

      {goals.length === 0 ? (
        <div className="py-10 px-4 text-center rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC]">
          <p className="text-xs font-semibold text-[#0F172A]">No wealth goals created yet</p>
          <p className="text-[11px] text-[#64748B] mt-1">
            Set a savings milestone or retirement target to track funding progress.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {goals.map((goal) => {
            const pct = goal.target > 0 ? Math.min(100, (goal.current / goal.target) * 100) : 0;

            return (
              <div key={goal.id} className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
                <div className="flex justify-between items-baseline">
                  <span className="text-xs font-semibold text-[#0F172A]">{goal.title}</span>
                  <span className="text-xs font-mono font-bold text-[#10B981]">{pct.toFixed(0)}%</span>
                </div>

                <div className="w-full bg-[#E2E8F0] rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-[#10B981] h-2 rounded-full transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex justify-between items-center text-[11px] text-[#64748B] pt-1">
                  <span className="font-mono">
                    ₹{goal.current.toLocaleString('en-IN')} of ₹{goal.target.toLocaleString('en-IN')}
                  </span>
                  <span className="font-semibold text-[#10B981] text-[10px]">
                    ₹{Math.max(0, goal.target - goal.current).toLocaleString('en-IN')} remaining
                  </span>
                </div>
                <div className="flex justify-between items-center text-[10px] text-[#64748B]">
                  <span>Paced at ₹{goal.monthly.toLocaleString('en-IN')}/mo</span>
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-[#64748B]" />
                    Target: {goal.targetDate}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
