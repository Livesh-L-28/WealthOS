'use client';

import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { InfoTooltip } from '../ui/InfoTooltip';
import { ChartContainer, FinancialTableFallback } from '../charts';

export interface HealthMetric {
  label: string;
  termKey?: 'solvency-ratio' | 'diversification';
  value: string;
  score: number;
  status: 'EXCELLENT' | 'GOOD' | 'NEEDS_ATTENTION';
  target: string;
  explanation: string;
}

interface FinancialHealthCardProps {
  totalAssets?: number;
  totalLiabilities?: number;
  liquidAssets?: number;
  inflows?: number;
  outflows?: number;
  hasHoldings?: boolean;
}

export function FinancialHealthCard({
  totalAssets = 0,
  totalLiabilities = 0,
  liquidAssets = 0,
  inflows = 0,
  outflows = 0,
  hasHoldings = false,
}: FinancialHealthCardProps) {
  const hasData = totalAssets > 0 || totalLiabilities > 0 || inflows > 0 || outflows > 0;

  const savingsRate = inflows > 0 ? ((inflows - outflows) / inflows) * 100 : 0;
  const debtToAsset = totalAssets > 0 ? (totalLiabilities / totalAssets) * 100 : 0;
  const runwayMonths = outflows > 0 ? liquidAssets / outflows : liquidAssets > 0 ? 6 : 0;

  const metrics: HealthMetric[] = [
    {
      label: 'Savings Rate',
      value: hasData ? `${savingsRate.toFixed(1)}%` : '0.0%',
      score: inflows > 0 ? Math.min(100, Math.max(0, Math.round(savingsRate * 3))) : 0,
      status: savingsRate >= 20 ? 'EXCELLENT' : savingsRate > 0 ? 'GOOD' : 'NEEDS_ATTENTION',
      target: '> 20.0%',
      explanation: inflows > 0 ? 'Surplus cash flow retained after settled expenses.' : 'Record inflows & expenses to compute savings rate.',
    },
    {
      label: 'Debt-to-Asset Solvency',
      termKey: 'solvency-ratio',
      value: hasData ? `${debtToAsset.toFixed(1)}%` : '0.0%',
      score: totalAssets > 0 ? Math.max(0, Math.round(100 - debtToAsset)) : 0,
      status: debtToAsset <= 35 ? 'EXCELLENT' : debtToAsset <= 50 ? 'GOOD' : 'NEEDS_ATTENTION',
      target: '< 35.0%',
      explanation: totalAssets > 0 ? 'Ratio of total liabilities against consolidated assets.' : 'Link asset and debt accounts to compute solvency.',
    },
    {
      label: 'Emergency Liquidity',
      value: `${runwayMonths.toFixed(1)} Months`,
      score: Math.min(100, Math.round((runwayMonths / 6) * 100)),
      status: runwayMonths >= 6 ? 'EXCELLENT' : runwayMonths >= 3 ? 'GOOD' : 'NEEDS_ATTENTION',
      target: '6.0 Months',
      explanation: 'Liquid cash reserves relative to monthly non-discretionary outflows.',
    },
    {
      label: 'Asset Diversification',
      termKey: 'diversification',
      value: hasHoldings ? 'Active' : 'Unallocated',
      score: hasHoldings ? 80 : 0,
      status: hasHoldings ? 'GOOD' : 'NEEDS_ATTENTION',
      target: 'Multi-Asset',
      explanation: hasHoldings ? 'Holdings spread across tracked asset classes.' : 'Add investments to evaluate asset class diversification.',
    },
  ];

  const overallScore = hasData
    ? Math.round(metrics.reduce((s, m) => s + m.score, 0) / metrics.length)
    : 0;

  const tableColumns = [
    { key: 'label', label: 'Financial Health Metric' },
    { key: 'value', label: 'Current Value' },
    { key: 'target', label: 'Target Benchmark' },
    { key: 'score', label: 'Pillar Score (/100)', align: 'right' as const },
    { key: 'status', label: 'Audit Status' },
  ];

  const tableData = metrics.map((m) => ({
    label: m.label,
    value: m.value,
    target: m.target,
    score: `${m.score} / 100`,
    status: m.status === 'EXCELLENT' ? 'Optimal' : m.status === 'GOOD' ? 'Good' : 'Needs Data / Attention',
  }));

  const narrativeText = hasData
    ? `Overall financial health score stands at ${overallScore}/100 based on live ledger balances and cash flow.`
    : 'Connect accounts and record transactions to compute your live 4-pillar financial health score.';

  return (
    <ChartContainer
      title="Financial Health & Solvency Ratios"
      subtitle="Deterministic solvency ratios and risk containment benchmarks verified across assets and debt"
      freshnessBadge={{
        label: hasData ? `Score: ${overallScore}/100` : 'Awaiting Data',
        variant: overallScore >= 70 ? 'positive' : 'neutral',
        icon: <ShieldCheck className="w-3.5 h-3.5" />,
      }}
      summaryNarrative={narrativeText}
      tableView={
        <FinancialTableFallback
          title="Financial Health & Risk Scorecard"
          columns={tableColumns}
          data={tableData}
          filename="wealthos_financial_health_scorecard.csv"
        />
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {metrics.map((m, idx) => (
          <div
            key={idx}
            className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-[#0F172A] flex items-center">
                  {m.label}
                  {m.termKey && <InfoTooltip termKey={m.termKey} />}
                </span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                    m.status === 'EXCELLENT'
                      ? 'bg-[#10B981]/10 text-[#059669]'
                      : m.status === 'GOOD'
                      ? 'bg-[#6475D8]/10 text-[#6475D8]'
                      : 'bg-[#F59E0B]/10 text-[#F59E0B]'
                  }`}
                >
                  {m.status === 'EXCELLENT' ? 'Optimal' : m.status === 'GOOD' ? 'Good' : 'Pending'}
                </span>
              </div>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-xl font-bold font-mono text-[#0F172A]">{m.value}</span>
                <span className="text-[11px] text-[#64748B]">Goal: {m.target}</span>
              </div>

              <div className="mt-2.5 h-1.5 w-full bg-[#E2E8F0] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    m.status === 'EXCELLENT'
                      ? 'bg-[#10B981]'
                      : m.status === 'GOOD'
                      ? 'bg-[#6475D8]'
                      : 'bg-[#F59E0B]'
                  }`}
                  style={{ width: `${m.score}%` }}
                />
              </div>
            </div>
            <p className="text-[11px] text-[#64748B] mt-2 pt-2 border-t border-[#E2E8F0]">
              {m.explanation}
            </p>
          </div>
        ))}
      </div>
    </ChartContainer>
  );
}
