'use client';

import React from 'react';
import { ShieldCheck } from 'lucide-react';
import {
  ChartContainer,
  FinancialHorizontalBarChart,
  FinancialTableFallback,
  HorizontalBarItem,
} from '../charts';
import { formatCurrency, formatPercentage } from '@/lib/formatters';

export interface BudgetCategory {
  id: string;
  name: string;
  allocated: number;
  spent: number;
  status: 'HEALTHY' | 'WARNING' | 'EXCEEDED';
}

interface BudgetProgressCardProps {
  categories?: BudgetCategory[];
}

export function BudgetProgressCard({ categories = [] }: BudgetProgressCardProps) {
  const totalAllocated = categories.reduce((s, c) => s + c.allocated, 0);
  const totalSpent = categories.reduce((s, c) => s + c.spent, 0);
  const remaining = totalAllocated - totalSpent;
  const utilization = totalAllocated > 0 ? (totalSpent / totalAllocated) * 100 : 0;

  const barItems: HorizontalBarItem[] = categories.map((cat) => ({
    id: cat.id,
    label: cat.name,
    value: cat.spent,
    secondaryValue: cat.allocated,
    color:
      cat.status === 'EXCEEDED'
        ? '#EF4444'
        : cat.status === 'WARNING'
        ? '#F59E0B'
        : '#10B981',
  }));

  const tableColumns = [
    { key: 'name', label: 'Budget Envelope' },
    { key: 'allocated', label: 'Allocated Limit (₹)', isCurrency: true, align: 'right' as const },
    { key: 'spent', label: 'Amount Spent (₹)', isCurrency: true, align: 'right' as const },
    { key: 'utilization', label: 'Utilization (%)', isPercentage: true, align: 'right' as const },
    { key: 'status', label: 'Health Status' },
  ];

  const tableData = categories.map((cat) => ({
    name: cat.name,
    allocated: cat.allocated,
    spent: cat.spent,
    utilization: cat.allocated > 0 ? (cat.spent / cat.allocated) * 100 : 0,
    status: cat.status === 'EXCEEDED' ? 'Exceeded' : cat.status === 'WARNING' ? 'Warning (>85%)' : 'Healthy',
  }));

  const narrativeText =
    categories.length === 0
      ? 'No monthly budget envelopes configured yet. Create a budget envelope to track category spend limits.'
      : `Total budget pool of ${formatCurrency(totalAllocated)} is ${formatPercentage(utilization, {
          showSign: false,
        })} consumed with ${formatCurrency(remaining)} remaining.`;

  return (
    <ChartContainer
      title="Monthly Budget & Envelope Tracking"
      subtitle="Active spend envelopes with real-time threshold warnings and overspending containment"
      termKey="budget"
      freshnessBadge={{
        label: `${utilization.toFixed(1)}% Utilized`,
        variant: utilization > 90 ? 'warning' : 'positive',
        icon: <ShieldCheck className="w-3 h-3" />,
      }}
      summaryNarrative={narrativeText}
      tableView={
        <FinancialTableFallback
          title="Budget Allocation & Spend Audit Ledger"
          columns={tableColumns}
          data={tableData}
          summaryRow={{
            name: 'Total Monthly Budget Envelope',
            allocated: totalAllocated,
            spent: totalSpent,
            utilization,
            status: utilization > 90 ? 'High' : 'Controlled',
          }}
          filename="wealthos_budget_envelopes.csv"
        />
      }
    >
      <div className="mb-5 p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
        <div className="flex justify-between items-baseline mb-2">
          <div>
            <span className="text-xs text-[#475569] font-medium">Spent so far: </span>
            <span className="text-base font-bold font-mono text-[#0F172A]">
              {formatCurrency(totalSpent)}
            </span>
          </div>
          <div>
            <span className="text-xs text-[#475569] font-medium">Remaining: </span>
            <span className="text-base font-bold font-mono text-[#10B981]">
              {formatCurrency(remaining)}
            </span>
          </div>
        </div>
        <div className="w-full bg-[#E2E8F0] rounded-full h-2.5 overflow-hidden">
          <div
            className={`h-2.5 rounded-full transition-all duration-500 ${
              utilization > 90
                ? 'bg-[#EF4444]'
                : utilization > 80
                ? 'bg-[#F59E0B]'
                : 'bg-[#10B981]'
            }`}
            style={{ width: `${Math.min(utilization, 100)}%` }}
          />
        </div>
        <div className="flex justify-between text-[11px] text-[#475569] mt-1.5 font-medium">
          <span>Budget Pool: {formatCurrency(totalAllocated)}</span>
          <span>Current Period</span>
        </div>
      </div>

      {barItems.length === 0 ? (
        <div className="h-36 rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] flex flex-col items-center justify-center text-center px-4">
          <p className="text-xs font-semibold text-[#0F172A]">No budget envelopes yet</p>
          <p className="text-[11px] text-[#64748B] mt-1">
            Create a category envelope to track monthly spending limits.
          </p>
        </div>
      ) : (
        <FinancialHorizontalBarChart
          items={barItems}
          showComparison={true}
          accessibleDescription="Budget Category Allocation and Spent Horizontal Bars"
        />
      )}
    </ChartContainer>
  );
}
