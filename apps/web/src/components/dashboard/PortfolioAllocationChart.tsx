'use client';

import React, { useState } from 'react';
import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import {
  ChartContainer,
  FinancialDonutChart,
  FinancialHorizontalBarChart,
  FinancialTableFallback,
  DonutSlice,
  HorizontalBarItem,
} from '../charts';
import { formatCurrency, formatPercentage } from '@/lib/formatters';

interface PortfolioAllocationChartProps {
  allocations?: DonutSlice[];
  sectors?: HorizontalBarItem[];
  totalValue?: number;
  investedCapital?: number;
  realizedPl?: number;
}

export function PortfolioAllocationChart({
  allocations = [],
  sectors = [],
  totalValue = 0,
  investedCapital = 0,
  realizedPl = 0,
}: PortfolioAllocationChartProps) {
  const [viewMode, setViewMode] = useState<'asset-class' | 'sectors'>('asset-class');

  const unrealizedPl = totalValue - investedCapital;
  const unrealizedPlPct = investedCapital > 0 ? (unrealizedPl / investedCapital) * 100 : 0;

  const tableColumns = [
    { key: 'label', label: 'Asset Class' },
    { key: 'value', label: 'Current Valuation (₹)', isCurrency: true, align: 'right' as const },
    { key: 'sharePct', label: 'Portfolio Share (%)', isPercentage: true, align: 'right' as const },
  ];

  const tableData = allocations.map((d) => ({
    label: d.label,
    value: d.value,
    sharePct: totalValue > 0 ? (d.value / totalValue) * 100 : 0,
  }));

  const narrativeText =
    totalValue === 0 && allocations.length === 0
      ? 'No investment holdings recorded yet. Add equities, mutual funds, or fixed deposits to track asset allocation and XIRR.'
      : `Total portfolio value of ${formatCurrency(totalValue)} reflects ${formatCurrency(unrealizedPl, {
          showSign: true,
        })} (${formatPercentage(unrealizedPlPct)}) unrealized mark-to-market appreciation.`;

  return (
    <ChartContainer
      title="Investment Portfolio & Asset Allocation"
      subtitle="Multi-asset distribution with live unrealized capital gains and sector concentration"
      termKey="asset-allocation"
      freshnessBadge={{
        label: 'Mark-to-Market',
        variant: 'positive',
        icon: <ShieldCheck className="w-3 h-3" />,
      }}
      valuationDate="Live Portfolio Sync"
      summaryNarrative={narrativeText}
      rightAction={
        <div className="flex items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-0.5 ml-1">
          <button
            onClick={() => setViewMode('asset-class')}
            className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all ${
              viewMode === 'asset-class'
                ? 'bg-white text-[#0F172A] shadow-xs border border-[#E2E8F0]'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            Asset Class
          </button>
          <button
            onClick={() => setViewMode('sectors')}
            className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all ${
              viewMode === 'sectors'
                ? 'bg-white text-[#0F172A] shadow-xs border border-[#E2E8F0]'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            Sectors
          </button>
        </div>
      }
      tableView={
        <FinancialTableFallback
          title="Portfolio Asset Allocation Holdings"
          columns={tableColumns}
          data={tableData}
          summaryRow={{
            label: 'Total Reconciled Portfolio',
            value: totalValue,
            sharePct: totalValue > 0 ? 100.0 : 0,
          }}
          filename="wealthos_portfolio_allocation.csv"
        />
      }
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5 p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
        <div>
          <span className="text-[11px] text-[#64748B] font-medium block">Portfolio Value</span>
          <span className="text-base font-bold font-mono text-[#0F172A]">
            {formatCurrency(totalValue)}
          </span>
        </div>
        <div>
          <span className="text-[11px] text-[#64748B] font-medium block">Invested Capital</span>
          <span className="text-base font-bold font-mono text-[#0F172A]">
            {formatCurrency(investedCapital)}
          </span>
        </div>
        <div>
          <span className="text-[11px] text-[#64748B] font-medium block">Unrealized P&amp;L</span>
          <span className="text-base font-bold font-mono text-[#10B981] flex items-center">
            <ArrowUpRight className="w-3.5 h-3.5 mr-0.5" />
            {formatCurrency(unrealizedPl, { notation: 'compact', showSign: true })} ({formatPercentage(unrealizedPlPct)})
          </span>
        </div>
        <div>
          <span className="text-[11px] text-[#64748B] font-medium block">Realized Capital Gains</span>
          <span className="text-base font-bold font-mono text-[#059669]">
            {formatCurrency(realizedPl)}
          </span>
        </div>
      </div>

      {allocations.length === 0 && sectors.length === 0 ? (
        <div className="h-44 rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] flex flex-col items-center justify-center text-center px-4">
          <p className="text-xs font-semibold text-[#0F172A]">No investment holdings recorded yet</p>
          <p className="text-[11px] text-[#64748B] mt-1">
            Add equities, mutual funds, or fixed deposits to view asset allocation.
          </p>
        </div>
      ) : viewMode === 'asset-class' ? (
        <FinancialDonutChart
          slices={allocations}
          totalValue={totalValue}
          centerLabel="Portfolio"
          accessibleDescription="Multi-Asset Allocation Donut Chart"
        />
      ) : (
        <div className="space-y-3 pt-2">
          <p className="text-xs font-semibold text-[#475569] mb-2">
            Sector Weightings vs Target Allocation Limits
          </p>
          <FinancialHorizontalBarChart
            items={sectors}
            showComparison={true}
            accessibleDescription="Sector Exposure Ranking Bars"
          />
        </div>
      )}
    </ChartContainer>
  );
}
