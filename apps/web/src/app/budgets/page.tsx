'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/lib/api';
import {
  PieChart,
  AlertTriangle,
  CheckCircle2,
  PlusCircle,
  TrendingDown,
  ShieldAlert,
  ShieldCheck,
  Calendar,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { CreateBudgetModal, NewBudgetData } from '@/components/modals/CreateBudgetModal';
import {
  ChartContainer,
  FinancialTableFallback,
  FinancialHorizontalBarChart,
  HorizontalBarItem,
} from '@/components/charts';
import { formatCurrency, formatPercentage } from '@/lib/formatters';

interface BudgetCategory {
  id: string;
  category: string;
  allocated: number;
  spent: number;
  currency: string;
}

const BUDGET_DATA: BudgetCategory[] = [
  {
    id: 'b-1',
    category: 'Housing & EMI',
    allocated: 45000.0,
    spent: 45000.0,
    currency: 'INR',
  },
  {
    id: 'b-2',
    category: 'Food & Groceries',
    allocated: 30000.0,
    spent: 22400.0,
    currency: 'INR',
  },
  {
    id: 'b-3',
    category: 'Transportation & Fuel',
    allocated: 15000.0,
    spent: 12150.0,
    currency: 'INR',
  },
  {
    id: 'b-4',
    category: 'Utilities & Telecom',
    allocated: 10000.0,
    spent: 8200.0,
    currency: 'INR',
  },
  {
    id: 'b-5',
    category: 'Discretionary & Dining',
    allocated: 25000.0,
    spent: 18800.0,
    currency: 'INR',
  },
  {
    id: 'b-6',
    category: 'Investments & SIPs',
    allocated: 55000.0,
    spent: 50000.0,
    currency: 'INR',
  },
];

export default function BudgetsPage() {
  const [budgets, setBudgets] = useState<BudgetCategory[]>(BUDGET_DATA);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const loadBudgets = useCallback(async () => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('wealthos_web_budgets') : null;
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) setBudgets(parsed);
      }
    } catch {}

    if (!apiClient.getAuthToken()) return;
    try {
      const res = await (apiClient as any).request('/api/v1/budgets?is_active=true');
      const items = Array.isArray(res) ? res : res?.data;
      if (Array.isArray(items) && items.length > 0) {
        const mapped: BudgetCategory[] = items.map((b: any) => {
          const allocs = Array.isArray(b.allocations) ? b.allocations : [];
          const allocSpent = allocs.reduce((s: number, a: any) => s + (parseFloat(a?.spent_amount || '0') || 0), 0);
          return {
            id: b.id,
            category: b.name || 'Budget Envelope',
            allocated: parseFloat(b.total_amount ?? b.total_budgeted ?? '0') || 0,
            spent: b.total_spent !== undefined ? parseFloat(b.total_spent || '0') : allocSpent,
            currency: b.currency || 'INR',
          };
        });
        setBudgets(mapped);
        localStorage.setItem('wealthos_web_budgets', JSON.stringify(mapped));
      }
    } catch {}
  }, []);

  useEffect(() => {
    loadBudgets();
  }, [loadBudgets]);

  const totalAllocated = budgets.reduce((sum, b) => sum + b.allocated, 0);
  const totalSpent = budgets.reduce((sum, b) => sum + b.spent, 0);
  const overallUtilization = totalAllocated > 0 ? (totalSpent / totalAllocated) * 100 : 0;
  const surplus = totalAllocated - totalSpent;
  const currentPeriodLabel = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const budgetTableColumns = [
    { key: 'category', label: 'Budget Envelope' },
    { key: 'allocated', label: 'Allocated Limit (₹)', isCurrency: true, align: 'right' as const },
    { key: 'spent', label: 'Spent Amount (₹)', isCurrency: true, align: 'right' as const },
    { key: 'variance', label: 'Remaining Surplus (₹)', isCurrency: true, align: 'right' as const },
    { key: 'ratio', label: 'Utilization (%)', isPercentage: true, align: 'right' as const },
    { key: 'status', label: 'Status' },
  ];

  const budgetTableData = budgets.map((b) => ({
    category: b.category,
    allocated: b.allocated,
    spent: b.spent,
    variance: b.allocated - b.spent,
    ratio: b.allocated > 0 ? (b.spent / b.allocated) * 100 : 0,
    status:
      b.spent > b.allocated
        ? 'Exceeded'
        : b.allocated > 0 && b.spent >= b.allocated * 0.85
        ? 'Approaching Limit'
        : 'Within Budget',
  }));

  const handleBudgetCreated = async (newB: NewBudgetData) => {
    const tempId = `b-${Date.now()}`;
    const record: BudgetCategory = {
      id: tempId,
      category: newB.category,
      allocated: newB.allocated,
      spent: 0,
      currency: 'INR',
    };
    const nextList = [...budgets, record];
    setBudgets(nextList);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('wealthos_web_budgets', JSON.stringify(nextList));
      }
    } catch {}

    if (apiClient.getAuthToken()) {
      try {
        const now = new Date();
        const startDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
        const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        const endDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
        const res = await (apiClient as any).request('/api/v1/budgets', {
          method: 'POST',
          body: JSON.stringify({
            name: newB.category,
            period_type: 'MONTHLY',
            start_date: startDate,
            end_date: endDate,
            total_amount: Math.max(1, newB.allocated).toFixed(2),
            currency: 'INR',
          }),
        });
        if (res?.id) {
          const syncedList = nextList.map((b) => (b.id === tempId ? { ...b, id: res.id } : b));
          setBudgets(syncedList);
          localStorage.setItem('wealthos_web_budgets', JSON.stringify(syncedList));
        }
      } catch {}
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-3 border-b border-[#E2E8F0]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">Budgets & Envelope Tracking</h1>
            <Badge variant="positive" size="sm">
              <Calendar className="w-3 h-3 mr-1 inline" />
              {currentPeriodLabel}
            </Badge>
          </div>
          <p className="text-xs text-[#64748B] mt-1">
            Category spend envelope allocations with real-time overspending alerts.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsCreateModalOpen(true)}
            className="gap-2"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>New Budget Envelope</span>
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#475569] uppercase tracking-wider">
              Total Budget Pool
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#6475D8]/10 flex items-center justify-center text-[#6475D8]">
              <PieChart className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-[#0F172A] mt-2">
            ₹{totalAllocated.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </p>
          <p className="text-xs text-[#475569] mt-1">Allocated across {budgets.length} active envelopes</p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#475569] uppercase tracking-wider">
              Settled Expenditure
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#F8FAFC] flex items-center justify-center text-[#0F172A]">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-[#0F172A] mt-2">
            ₹{totalSpent.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </p>
          <p className="text-xs text-[#475569] mt-1">
            {overallUtilization.toFixed(1)}% of total allocation consumed
          </p>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#475569] uppercase tracking-wider">
              Budget Headroom
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#10B981]/10 flex items-center justify-center text-[#10B981]">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-bold text-[#10B981] mt-2">
            ₹{surplus.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </p>
          <p className="text-xs text-[#10B981] font-medium mt-1">Available spending capacity</p>
        </Card>
      </div>

      {/* Envelope Progress Bars */}
      <ChartContainer
        title="Envelope Allocations & Health Indicators"
        subtitle="Real-time variance gauges against current billing cycle with overspend containment"
        freshnessBadge={{
          label: `${overallUtilization.toFixed(1)}% Pool Utilized`,
          variant: overallUtilization > 90 ? 'warning' : 'positive',
          icon: <ShieldCheck className="w-3 h-3" />,
        }}
        summaryNarrative={`Total allocated envelope pool is ${formatCurrency(totalAllocated)} with ${formatCurrency(surplus)} remaining headroom.`}
        tableView={
          <FinancialTableFallback
            title="Budget Envelopes Master Ledger"
            columns={budgetTableColumns}
            data={budgetTableData}
            summaryRow={{
              category: 'Consolidated Monthly Budget Pool',
              allocated: totalAllocated,
              spent: totalSpent,
              variance: surplus,
              ratio: overallUtilization,
              status: overallUtilization > 90 ? 'High' : 'Controlled',
            }}
            filename="wealthos_budgets_ledger.csv"
          />
        }
      >
        <div className="space-y-5">
          {budgets.map((b) => {
            const ratio = (b.spent / b.allocated) * 100;
            const isOverspent = ratio > 100;
            const isWarning = ratio >= 85 && ratio <= 100;

            return (
              <div
                key={b.id}
                className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                  <div className="flex items-center gap-2">
                    {isOverspent && (
                      <AlertCircle className="w-4 h-4 text-[#EF4444] flex-shrink-0" />
                    )}
                    {isWarning && (
                      <AlertTriangle className="w-4 h-4 text-[#F59E0B] flex-shrink-0" />
                    )}
                    {!isOverspent && !isWarning && (
                      <CheckCircle2 className="w-4 h-4 text-[#10B981] flex-shrink-0" />
                    )}
                    <span className="font-semibold text-sm text-[#0F172A]">{b.category}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-medium text-[#475569]">
                      ₹{b.spent.toLocaleString('en-IN')} / ₹{b.allocated.toLocaleString('en-IN')}
                    </span>
                    <Badge
                      variant={
                        isOverspent
                          ? 'negative'
                          : isWarning
                          ? 'warning'
                          : 'positive'
                      }
                      size="sm"
                    >
                      {ratio.toFixed(1)}%
                    </Badge>
                  </div>
                </div>

                <div className="w-full bg-[#E2E8F0] rounded-full h-2.5 overflow-hidden">
                  <div
                    className={`h-2.5 rounded-full transition-all duration-500 ${
                      isOverspent
                        ? 'bg-[#EF4444]'
                        : isWarning
                        ? 'bg-[#F59E0B]'
                        : 'bg-[#10B981]'
                    }`}
                    style={{ width: `${Math.min(ratio, 100)}%` }}
                  />
                </div>

                <div className="flex justify-between items-center text-[11px] text-[#475569] pt-1">
                  <span>
                    {isOverspent
                      ? `Overspent by ₹${(b.spent - b.allocated).toLocaleString('en-IN')}`
                      : `Remaining: ₹${(b.allocated - b.spent).toLocaleString('en-IN')}`}
                  </span>
                  <span className="font-medium text-[#0F172A]">
                    {isOverspent ? 'Budget Exceeded' : isWarning ? 'Close to Limit' : 'Within Budget'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </ChartContainer>

      {/* Create Budget Modal */}
      <CreateBudgetModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onBudgetCreated={handleBudgetCreated}
      />
    </div>
  );
}
