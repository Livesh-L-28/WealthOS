'use client';

import React, { useState } from 'react';
import {
  Wallet,
  Scale,
  ShieldCheck,
  TrendingUp,
  Target,
  RefreshCw,
  SlidersHorizontal,
  Calendar,
} from 'lucide-react';
import { InfoTooltip } from '../ui/InfoTooltip';
import { formatCurrency } from '@/lib/formatters';

export type DashboardPeriod = '1M' | '3M' | 'YTD' | '1Y' | 'ALL';

interface DashboardExecutiveSummaryProps {
  period: DashboardPeriod;
  onPeriodChange: (period: DashboardPeriod) => void;
  onCustomizeClick: () => void;
  lastUpdatedText?: string;
  onRefresh?: () => void;
  netWorth?: number;
  totalAssets?: number;
  liquidAssets?: number;
  investedAssets?: number;
  totalLiabilities?: number;
  inflows?: number;
  outflows?: number;
  goalsSaved?: number;
  goalsTarget?: number;
  goalsProgressPct?: number;
}

export function DashboardExecutiveSummary({
  period,
  onPeriodChange,
  onCustomizeClick,
  lastUpdatedText = 'Just now',
  onRefresh,
  netWorth = 0,
  totalAssets = 0,
  liquidAssets = 0,
  investedAssets = 0,
  totalLiabilities = 0,
  inflows = 0,
  outflows = 0,
  goalsSaved = 0,
  goalsTarget = 0,
  goalsProgressPct = 0,
}: DashboardExecutiveSummaryProps) {
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefreshClick = () => {
    setIsRefreshing(true);
    if (onRefresh) onRefresh();
    setTimeout(() => setIsRefreshing(false), 600);
  };

  const netCashFlow = inflows - outflows;
  const savingsRate = inflows > 0 ? (netCashFlow / inflows) * 100 : 0;
  const solvencyRatio =
    totalLiabilities > 0 ? totalAssets / totalLiabilities : totalAssets > 0 ? null : 0;
  const clampedGoalPct = Math.max(0, Math.min(goalsProgressPct, 100));

  return (
    <div className="space-y-4">
      {/* Top Bar: Reporting Period & Stale Data Timestamp */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3.5 rounded-2xl bg-white border border-[#E2E8F0] shadow-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-[#10B981]" />
            Reporting Period:
          </span>
          <div className="flex items-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-0.5">
            {(
              [
                { id: '1M', label: 'This Month' },
                { id: '3M', label: 'Last 3M' },
                { id: 'YTD', label: 'Year-to-Date' },
                { id: 'ALL', label: 'All Time' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onPeriodChange(p.id)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-lg transition ${
                  period === p.id
                    ? 'bg-white text-[#0F172A] font-semibold shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <div className="flex items-center gap-1.5 text-[11px] text-[#64748B] bg-[#F8FAFC] px-2.5 py-1 rounded-xl border border-[#E2E8F0]">
            <span className="w-2 h-2 rounded-full bg-[#10B981]"></span>
            <span>Synced: {lastUpdatedText}</span>
            <button
              type="button"
              onClick={handleRefreshClick}
              className={`p-0.5 text-[#64748B] hover:text-[#0F172A] rounded transition ${
                isRefreshing ? 'animate-spin' : ''
              }`}
              title="Refresh ledger state"
              aria-label="Refresh ledger state"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
          </div>

          <button
            type="button"
            onClick={onCustomizeClick}
            className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#0F172A] bg-[#F8FAFC] hover:bg-[#F1F5F9] rounded-xl border border-[#E2E8F0] transition"
          >
            <SlidersHorizontal className="w-3 h-3 text-[#64748B]" />
            <span>Customize</span>
          </button>
        </div>
      </div>

      {/* 5-Question Executive Clarity Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {/* Q1: Net Worth */}
        <div className="p-4 rounded-2xl bg-white border border-[#E2E8F0] shadow-xs relative group hover:border-[#10B981]/40 transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] flex items-center gap-1">
              1. Total Net Worth
              <InfoTooltip termKey="net-worth" />
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-[#10B981]/15 text-[#059669] tracking-wider">
                ACTUAL
              </span>
              <div className="w-7 h-7 rounded-xl bg-[#10B981]/10 text-[#10B981] flex items-center justify-center">
                <Scale className="w-3.5 h-3.5" />
              </div>
            </div>
          </div>
          <p className="text-xl font-bold font-mono text-[#0F172A] mt-2">
            {formatCurrency(netWorth)}
          </p>
          <p className="text-[11px] font-medium text-[#64748B] mt-1">
            {totalAssets === 0 && totalLiabilities === 0 ? 'No accounts linked yet' : 'Verified ledger balance'}
          </p>
          <p className="text-[10px] text-[#64748B] mt-1">
            Own {formatCurrency(totalAssets, { notation: 'compact' })} &minus; Owe {formatCurrency(totalLiabilities, { notation: 'compact' })}
          </p>
        </div>

        {/* Q2: Assets */}
        <div className="p-4 rounded-2xl bg-white border border-[#E2E8F0] shadow-xs relative group hover:border-[#10B981]/40 transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] flex items-center gap-1">
              2. What I Own (Assets)
              <InfoTooltip termKey="assets" />
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-[#10B981]/15 text-[#059669] tracking-wider">
                ACTUAL
              </span>
              <div className="w-7 h-7 rounded-xl bg-[#10B981]/10 text-[#10B981] flex items-center justify-center">
                <Wallet className="w-3.5 h-3.5" />
              </div>
            </div>
          </div>
          <p className="text-xl font-bold font-mono text-[#0F172A] mt-2">
            {formatCurrency(totalAssets)}
          </p>
          <p className="text-[11px] text-[#10B981] font-medium mt-1">
            Cash, Stocks & Funds
          </p>
          <p className="text-[10px] text-[#64748B] mt-1">
            {formatCurrency(liquidAssets, { notation: 'compact' })} Liquid &bull; {formatCurrency(investedAssets, { notation: 'compact' })} Invested
          </p>
        </div>

        {/* Q3: Liabilities */}
        <div className="p-4 rounded-2xl bg-white border border-[#E2E8F0] shadow-xs relative group hover:border-[#EF4444]/40 transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] flex items-center gap-1">
              3. What I Owe (Debts)
              <InfoTooltip termKey="liabilities" />
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-[#10B981]/15 text-[#059669] tracking-wider">
                ACTUAL
              </span>
              <div className="w-7 h-7 rounded-xl bg-[#EF4444]/10 text-[#EF4444] flex items-center justify-center">
                <ShieldCheck className="w-3.5 h-3.5" />
              </div>
            </div>
          </div>
          <p className="text-xl font-bold font-mono text-[#EF4444] mt-2">
            {formatCurrency(totalLiabilities)}
          </p>
          <p className="text-[11px] text-[#64748B] font-medium mt-1">
            {solvencyRatio === null
              ? 'Solvency Ratio: Debt-Free'
              : `Solvency Ratio: ${solvencyRatio.toFixed(2)}x`}
            <InfoTooltip termKey="solvency-ratio" />
          </p>
          <p className="text-[10px] text-[#64748B] mt-1">
            {totalLiabilities === 0 ? 'No outstanding liabilities' : 'Active credit & loan balances'}
          </p>
        </div>

        {/* Q4: Cashflow */}
        <div className="p-4 rounded-2xl bg-white border border-[#E2E8F0] shadow-xs relative group hover:border-[#10B981]/40 transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] flex items-center gap-1">
              4. Net Cash Flow
              <InfoTooltip termKey="cash-flow" />
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-[#10B981]/15 text-[#059669] tracking-wider">
                ACTUAL
              </span>
              <div className="w-7 h-7 rounded-xl bg-[#6475D8]/10 text-[#6475D8] flex items-center justify-center">
                <TrendingUp className="w-3.5 h-3.5" />
              </div>
            </div>
          </div>
          <p className={`text-xl font-bold font-mono mt-2 ${netCashFlow >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>
            {formatCurrency(netCashFlow, { showSign: true })}
          </p>
          <p className="text-[11px] text-[#0F172A] font-medium mt-1">
            {savingsRate.toFixed(1)}% Savings Rate
          </p>
          <p className="text-[10px] text-[#64748B] mt-1">
            In {formatCurrency(inflows, { notation: 'compact' })} &minus; Out {formatCurrency(outflows, { notation: 'compact' })}
          </p>
        </div>

        {/* Q5: Goals Progress */}
        <div className="p-4 rounded-2xl bg-white border border-[#E2E8F0] shadow-xs relative group hover:border-[#10B981]/40 transition">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] flex items-center gap-1">
              5. Goals Progress
              <InfoTooltip content="Percentage of active milestone targets currently funded across your wealth accounts." />
            </span>
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-[#3B82F6]/15 text-[#1D4ED8] tracking-wider">
                PROJECTED
              </span>
              <div className="w-7 h-7 rounded-xl bg-[#10B981]/10 text-[#10B981] flex items-center justify-center">
                <Target className="w-3.5 h-3.5" />
              </div>
            </div>
          </div>
          <p className="text-xl font-bold font-mono text-[#0F172A] mt-2">
            {clampedGoalPct.toFixed(1)}%
          </p>
          <div className="w-full bg-[#E2E8F0] rounded-full h-1.5 mt-2">
            <div className="bg-[#10B981] h-1.5 rounded-full transition-all" style={{ width: `${clampedGoalPct}%` }}></div>
          </div>
          <p className="text-[10px] text-[#64748B] mt-1">
            {goalsTarget > 0
              ? `${formatCurrency(goalsSaved, { notation: 'compact' })} saved of ${formatCurrency(goalsTarget, { notation: 'compact' })}`
              : 'No goals configured yet'}
          </p>
        </div>
      </div>
    </div>
  );
}
