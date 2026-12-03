'use client';

import React from 'react';
import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import {
  ChartContainer,
  FinancialBarChart,
  FinancialTableFallback,
  BarSeriesGroup,
} from '../charts';
import { formatCurrency, formatPercentage } from '@/lib/formatters';

export interface MonthlyCashFlow {
  month: string;
  sublabel: string;
  income: number;
  expenses: number;
  net: number;
}

interface CashFlowChartProps {
  cashFlowData?: MonthlyCashFlow[];
}

export function CashFlowChart({ cashFlowData = [] }: CashFlowChartProps) {
  const current =
    cashFlowData.length > 0
      ? cashFlowData[cashFlowData.length - 1]
      : { month: 'Current', sublabel: 'Current Month', income: 0, expenses: 0, net: 0 };

  const savingsRate = current.income > 0 ? (current.net / current.income) * 100 : 0;

  const barGroups: BarSeriesGroup[] = cashFlowData.map((d) => ({
    label: d.month.split(' ')[0],
    sublabel: d.sublabel,
    values: [
      {
        key: 'income',
        label: 'Inflow (Earned)',
        value: d.income,
        color: '#10B981',
      },
      {
        key: 'expenses',
        label: 'Outflow (Spent)',
        value: d.expenses,
        color: '#6475D8',
      },
    ],
  }));

  const tableColumns = [
    { key: 'month', label: 'Month' },
    { key: 'income', label: 'Total Inflows (₹)', isCurrency: true, align: 'right' as const },
    { key: 'expenses', label: 'Total Outflows (₹)', isCurrency: true, align: 'right' as const },
    { key: 'net', label: 'Net Cash Surplus (₹)', isCurrency: true, align: 'right' as const },
    { key: 'savingsRate', label: 'Savings Rate (%)', isPercentage: true, align: 'right' as const },
  ];

  const tableData = cashFlowData.map((d) => ({
    month: d.month,
    income: d.income,
    expenses: d.expenses,
    net: d.net,
    savingsRate: d.income > 0 ? (d.net / d.income) * 100 : 0,
  }));

  const narrativeText =
    cashFlowData.length === 0
      ? 'No cash flow transactions recorded yet. Operating inflows and outflows appear here automatically.'
      : `Current period retained cash flow stands at ${formatCurrency(current.net)} (${formatPercentage(savingsRate, {
          showSign: false,
        })} savings rate). Operating liquidity excludes internal transfers.`;

  return (
    <ChartContainer
      title="Income vs Expenses (Monthly Cash Flow)"
      subtitle="Visual comparison of money coming in versus money going out with internal transfers strictly excluded"
      termKey="cash-flow"
      freshnessBadge={{
        label: 'Zero Double-Counting',
        variant: 'positive',
        icon: <ShieldCheck className="w-3 h-3" />,
      }}
      summaryNarrative={narrativeText}
      tableView={
        <FinancialTableFallback
          title="Monthly Cash Flow Audit Ledger"
          columns={tableColumns}
          data={tableData}
          filename="wealthos_cash_flow_ledger.csv"
        />
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5 p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
        <div>
          <span className="text-[11px] text-[#64748B] font-medium block">Monthly Income</span>
          <span className="text-lg font-bold font-mono text-[#10B981]">
            {formatCurrency(current.income)}
          </span>
        </div>
        <div>
          <span className="text-[11px] text-[#64748B] font-medium block">Monthly Expenses</span>
          <span className="text-lg font-bold font-mono text-[#6475D8]">
            {formatCurrency(current.expenses)}
          </span>
        </div>
        <div>
          <span className="text-[11px] text-[#64748B] font-medium block">Remaining Cash Flow</span>
          <span className="text-lg font-bold font-mono text-[#059669] flex items-center gap-1">
            <ArrowUpRight className="w-4 h-4" />
            {formatCurrency(current.net, { showSign: true })} ({formatPercentage(savingsRate, { showSign: false })})
          </span>
        </div>
      </div>

      {barGroups.length === 0 ? (
        <div className="h-44 rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] flex flex-col items-center justify-center text-center px-4">
          <p className="text-xs font-semibold text-[#0F172A]">No cash flow activity yet</p>
          <p className="text-[11px] text-[#64748B] mt-1">
            Log an income deposit or expense transaction to view monthly inflow vs outflow bars.
          </p>
        </div>
      ) : (
        <FinancialBarChart
          groups={barGroups}
          accessibleDescription="Monthly Inflows vs Outflows Grouped Bar Chart"
        />
      )}
    </ChartContainer>
  );
}
