'use client';

import React, { useState } from 'react';
import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import {
  ChartContainer,
  ChartTimeRange,
  FinancialAreaChart,
  FinancialWaterfallChart,
  FinancialTableFallback,
  WaterfallStep,
} from '../charts';
import { formatCurrency, formatPercentage } from '@/lib/formatters';

interface DataPoint {
  label: string;
  date: string;
  value: number;
}

interface WealthOverviewCardProps {
  netWorth?: number;
  inflows?: number;
  outflows?: number;
  series?: DataPoint[];
}

export function WealthOverviewCard({
  netWorth = 0,
  inflows = 0,
  outflows = 0,
  series,
}: WealthOverviewCardProps) {
  const [range, setRange] = useState<ChartTimeRange>('1M');
  const [viewMode, setViewMode] = useState<'trend' | 'waterfall'>('trend');

  const todayLabel = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  const todayFull = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

  const data: DataPoint[] =
    series && series.length > 0
      ? series
      : [{ label: todayLabel, date: todayFull, value: netWorth }];

  const startVal = data[0].value;
  const currentVal = data[data.length - 1].value;
  const delta = currentVal - startVal;
  const deltaPct = startVal !== 0 ? (delta / Math.abs(startVal)) * 100 : 0;

  const waterfallSteps: WaterfallStep[] = [
    { label: 'Opening Net', sublabel: 'Period Baseline', amount: Math.max(0, currentVal - (inflows - outflows)), isTotal: true, color: '#475569' },
    { label: 'Inflows', sublabel: 'Income & Credits', amount: inflows, color: '#10B981' },
    { label: 'Outflows', sublabel: 'Expenses & Debits', amount: -Math.abs(outflows), color: '#EF4444' },
    { label: 'Current Net', sublabel: 'Reconciled Net Worth', amount: currentVal, isTotal: true, color: '#059669' },
  ];

  const tableColumns = [
    { key: 'date', label: 'Valuation Date' },
    { key: 'label', label: 'Milestone' },
    { key: 'value', label: 'Net Worth (₹)', isCurrency: true, align: 'right' as const },
    { key: 'growthPct', label: 'Change from Start (%)', isPercentage: true, align: 'right' as const },
  ];

  const tableData = data.map((d) => ({
    date: d.date,
    label: d.label,
    value: d.value,
    growthPct: startVal !== 0 ? ((d.value - startVal) / Math.abs(startVal)) * 100 : 0,
  }));

  const narrativeText =
    currentVal === 0 && inflows === 0 && outflows === 0
      ? 'No net worth history recorded yet. Link a bank or investment account to start tracking your double-entry net worth.'
      : `In this ${range} window, consolidated net worth is ${formatCurrency(currentVal)} (${formatCurrency(delta, {
          showSign: true,
        })}, ${formatPercentage(deltaPct)}).`;

  return (
    <ChartContainer
      title="Consolidated Net Worth"
      subtitle="Total assets less current liabilities, verified against general journal double-entry balances"
      termKey="net-worth"
      freshnessBadge={{
        label: 'Double-Entry Grounded',
        variant: 'positive',
        icon: <ShieldCheck className="w-3 h-3" />,
      }}
      valuationDate={`Updated ${todayFull}`}
      timeRange={range}
      onTimeRangeChange={setRange}
      summaryNarrative={narrativeText}
      rightAction={
        <div className="flex items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-0.5 ml-1">
          <button
            onClick={() => setViewMode('trend')}
            className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all ${
              viewMode === 'trend'
                ? 'bg-white text-[#0F172A] shadow-xs border border-[#E2E8F0]'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            Trend
          </button>
          <button
            onClick={() => setViewMode('waterfall')}
            className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all ${
              viewMode === 'waterfall'
                ? 'bg-white text-[#0F172A] shadow-xs border border-[#E2E8F0]'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            Waterfall
          </button>
        </div>
      }
      tableView={
        <FinancialTableFallback
          title="Consolidated Net Worth History"
          columns={tableColumns}
          data={tableData}
          filename={`wealthos_net_worth_${range.toLowerCase()}.csv`}
        />
      }
    >
      <div className="flex items-baseline gap-3 mb-4">
        <span className="text-3xl font-bold tracking-tight text-[#0F172A] font-mono">
          {formatCurrency(currentVal)}
        </span>
        <span className="inline-flex items-center text-xs font-semibold text-[#10B981] bg-[#10B981]/10 px-2 py-0.5 rounded-full border border-[#10B981]/20">
          <ArrowUpRight className="w-3.5 h-3.5 mr-0.5" />
          {formatCurrency(delta, { showSign: true })} ({formatPercentage(deltaPct)})
        </span>
      </div>

      {currentVal === 0 && data.length <= 1 ? (
        <div className="h-44 rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] flex flex-col items-center justify-center text-center px-4">
          <p className="text-xs font-semibold text-[#0F172A]">No net worth history yet</p>
          <p className="text-[11px] text-[#64748B] mt-1">
            Add an account or record a transaction to visualize your wealth trajectory.
          </p>
        </div>
      ) : viewMode === 'trend' ? (
        <FinancialAreaChart
          data={data}
          color="#10B981"
          gradientId="netWorthTrendGradient"
          metricName="Net Worth"
          accessibleDescription="Consolidated Net Worth Historical Trajectory Area Chart"
        />
      ) : (
        <FinancialWaterfallChart
          steps={waterfallSteps}
          accessibleDescription="Net Worth Movement Waterfall Walk"
        />
      )}
    </ChartContainer>
  );
}
