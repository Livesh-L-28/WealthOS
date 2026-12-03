'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  UploadCloud,
  PlusCircle,
  Sparkles,
  Landmark,
  ArrowRightLeft,
  DollarSign,
  ArrowDownRight,
  Wallet,
  CreditCard,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { WealthOverviewCard } from '@/components/dashboard/WealthTrendChart';
import { FinancialSummaryCards, SummaryCardItem } from '@/components/dashboard/FinancialSummaryCards';
import { CashFlowChart, MonthlyCashFlow } from '@/components/dashboard/CashFlowChart';
import { PortfolioAllocationChart } from '@/components/dashboard/PortfolioAllocationChart';
import { BudgetProgressCard, BudgetCategory } from '@/components/dashboard/BudgetProgressCard';
import { FinancialHealthCard } from '@/components/dashboard/FinancialHealthCard';
import { FinancialGoalsCard, GoalSummary } from '@/components/dashboard/FinancialGoalsCard';
import { RecentTransactionsTable } from '@/components/dashboard/RecentTransactionsTable';
import { RecentActivityCard, ActivityEvent } from '@/components/dashboard/RecentActivityCard';
import { QuickActionsCard } from '@/components/dashboard/QuickActionsCard';
import {
  DashboardExecutiveSummary,
  DashboardPeriod,
} from '@/components/dashboard/DashboardExecutiveSummary';
import { OnboardingChecklist } from '@/components/dashboard/OnboardingChecklist';
import {
  CustomizeDashboardModal,
  DashboardCardConfig,
} from '@/components/dashboard/CustomizeDashboardModal';
import { AddAccountModal } from '@/components/modals/AddAccountModal';
import { AddTransactionModal } from '@/components/modals/AddTransactionModal';
import { AddInvestmentModal } from '@/components/modals/AddInvestmentModal';
import { CreateBudgetModal } from '@/components/modals/CreateBudgetModal';
import { CreateGoalModal } from '@/components/modals/CreateGoalModal';
import { UploadDocumentModal } from '@/components/modals/UploadDocumentModal';
import { TransferFundsModal } from '@/components/modals/TransferFundsModal';
import { RecordIncomeModal } from '@/components/modals/RecordIncomeModal';
import { apiClient } from '@/lib/api';

const DEFAULT_CARD_CONFIG: DashboardCardConfig[] = [
  { id: 'wealth-trend', label: 'Net Worth Trajectory', description: 'Consolidated area chart with historical milestones', visible: true },
  { id: 'summary-kpis', label: 'Financial Summary Cards', description: 'Assets, liabilities, monthly inflows, and outflows', visible: true },
  { id: 'cashflow', label: 'Monthly Cash Flow', description: 'Inflow vs outflow grouped comparison', visible: true },
  { id: 'allocation', label: 'Portfolio Allocation', description: 'Multi-asset distribution and live unrealized returns', visible: true },
  { id: 'budgets', label: 'Budget Envelope Tracking', description: 'Category spend limits and overspending warnings', visible: true },
  { id: 'health', label: 'Solvency & Financial Health', description: 'Debt ratios and emergency liquidity runway', visible: true },
  { id: 'goals', label: 'Financial Goals Progress', description: 'Milestone trajectories and monthly savings targets', visible: true },
  { id: 'quick-actions', label: 'Quick Actions & Insights', description: 'Copilot alerts and direct entry shortcuts', visible: true },
  { id: 'transactions', label: 'Recent Transactions Ledger', description: 'Settled general journal entries', visible: true },
  { id: 'activity', label: 'Audit Event Log', description: 'Compliance audit trail and system events', visible: true },
];

export default function DashboardPage() {
  const [period, setPeriod] = useState<DashboardPeriod>('1M');
  const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);
  const [cards, setCards] = useState<DashboardCardConfig[]>(DEFAULT_CARD_CONFIG);
  const [activeModal, setActiveModal] = useState<
    'account' | 'transaction' | 'investment' | 'budget' | 'goal' | 'document' | 'transfer' | 'income' | null
  >(null);

  // Live backend state (zero demo data)
  const [totalAssets, setTotalAssets] = useState(0);
  const [liquidAssets, setLiquidAssets] = useState(0);
  const [investedAssets, setInvestedAssets] = useState(0);
  const [totalLiabilities, setTotalLiabilities] = useState(0);
  const [accountCount, setAccountCount] = useState(0);
  const [inflows, setInflows] = useState(0);
  const [outflows, setOutflows] = useState(0);
  const [cashFlowData, setCashFlowData] = useState<MonthlyCashFlow[]>([]);
  const [budgets, setBudgets] = useState<BudgetCategory[]>([]);
  const [goals, setGoals] = useState<GoalSummary[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<any[]>([]);
  const [activities, setActivities] = useState<ActivityEvent[]>([]);
  const [portfolioValue, setPortfolioValue] = useState(0);
  const [investedCapital, setInvestedCapital] = useState(0);
  const [realizedPl, setRealizedPl] = useState(0);
  const [hasDocuments, setHasDocuments] = useState(false);

  const loadDashboardData = useCallback(async () => {
    if (!apiClient.getAuthToken()) return;
    try {
      const [accRes, tbRes, jrnRes, bdgRes, goalRes, portRes, docRes] = await Promise.allSettled([
        (apiClient as any).request('/api/v1/accounting/accounts?is_active=true'),
        (apiClient as any).request('/api/v1/accounting/reports/trial-balance'),
        (apiClient as any).request('/api/v1/accounting/journals?limit=25'),
        (apiClient as any).request('/api/v1/budgets?is_active=true'),
        (apiClient as any).request('/api/v1/goals'),
        (apiClient as any).request('/api/v1/investments/portfolio'),
        (apiClient as any).request('/api/v1/documents'),
      ]);

      // Accounts & Trial Balance
      const rawAccounts = accRes.status === 'fulfilled'
        ? (Array.isArray(accRes.value) ? accRes.value : accRes.value?.data || [])
        : [];
      const tbAccounts = tbRes.status === 'fulfilled'
        ? (tbRes.value?.accounts || tbRes.value?.data?.accounts || [])
        : [];

      const balMap = new Map<string, number>();
      for (const item of tbAccounts) {
        const deb = parseFloat(item?.debit_balance || '0') || 0;
        const cred = parseFloat(item?.credit_balance || '0') || 0;
        balMap.set(item.account_id, item.normal_balance === 'DEBIT' ? deb - cred : cred - deb);
      }

      let assetsSum = 0;
      let liabSum = 0;
      let liquidSum = 0;
      let acctCnt = 0;
      for (const a of rawAccounts) {
        if (!a || a.is_active === false) continue;
        const bal = balMap.get(a.id) ?? 0;
        if (a.account_type === 'ASSET') {
          acctCnt++;
          assetsSum += bal;
          const lower = String(a.account_name || '').toLowerCase();
          if (!lower.includes('demat') && !lower.includes('equit')) {
            liquidSum += bal;
          }
        } else if (a.account_type === 'LIABILITY') {
          acctCnt++;
          liabSum += Math.abs(bal);
        }
      }
      setAccountCount(acctCnt);
      setTotalAssets(assetsSum);
      setTotalLiabilities(liabSum);
      setLiquidAssets(liquidSum);

      // Portfolio
      if (portRes.status === 'fulfilled' && portRes.value) {
        const p = portRes.value?.data || portRes.value;
        const pv = parseFloat(p?.total_market_value || p?.market_value || '0') || 0;
        const ic = parseFloat(p?.total_cost_basis || p?.invested_capital || '0') || 0;
        const rp = parseFloat(p?.realized_pnl || '0') || 0;
        setPortfolioValue(pv);
        setInvestedCapital(ic);
        setRealizedPl(rp);
        setInvestedAssets(pv);
      }

      // Journals -> Cash flow & Recent Transactions
      const rawJournals = jrnRes.status === 'fulfilled'
        ? (Array.isArray(jrnRes.value) ? jrnRes.value : jrnRes.value?.items || jrnRes.value?.data || [])
        : [];
      let inf = 0;
      let outf = 0;
      const mappedTx = rawJournals.slice(0, 10).map((j: any) => {
        const amt = parseFloat(j?.total_debit || j?.amount || '0') || 0;
        const desc = j?.description || 'Journal Entry';
        const isCredit = String(j?.entry_type || '').toUpperCase().includes('INCOME') ||
          String(desc).toLowerCase().includes('salary') ||
          String(desc).toLowerCase().includes('dividend');
        if (isCredit) inf += amt;
        else outf += amt;
        return {
          id: j.id || `JE-${Date.now()}`,
          name: desc,
          account: j.reference_id || 'General Ledger',
          category: j.entry_type || 'STANDARD',
          date: j.entry_date ? String(j.entry_date).slice(0, 10) : 'Today',
          amount: amt,
          type: isCredit ? 'CREDIT' : 'DEBIT',
          status: 'RECONCILED' as const,
        };
      });
      setInflows(inf);
      setOutflows(outf);
      setRecentTransactions(mappedTx);
      if (inf > 0 || outf > 0) {
        const monthLabel = new Date().toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
        setCashFlowData([{ month: monthLabel, sublabel: `${monthLabel} (MTD)`, income: inf, expenses: outf, net: inf - outf }]);
      } else {
        setCashFlowData([]);
      }

      // Budgets
      const rawBudgets = bdgRes.status === 'fulfilled'
        ? (Array.isArray(bdgRes.value) ? bdgRes.value : bdgRes.value?.data || [])
        : [];
      setBudgets(
        rawBudgets.map((b: any) => {
          const allocs = Array.isArray(b.allocations) ? b.allocations : [];
          const spent = b.total_spent !== undefined
            ? parseFloat(b.total_spent || '0') || 0
            : allocs.reduce((s: number, a: any) => s + (parseFloat(a?.spent_amount || '0') || 0), 0);
          const allocated = parseFloat(b.total_amount ?? b.total_budgeted ?? '0') || 0;
          const pct = allocated > 0 ? (spent / allocated) * 100 : 0;
          return {
            id: b.id,
            name: b.name || 'Budget Envelope',
            allocated,
            spent,
            status: pct > 100 ? 'EXCEEDED' : pct > 85 ? 'WARNING' : 'HEALTHY',
          };
        })
      );

      // Goals
      const rawGoals = goalRes.status === 'fulfilled'
        ? (Array.isArray(goalRes.value) ? goalRes.value : goalRes.value?.data || [])
        : [];
      setGoals(
        rawGoals.map((g: any) => ({
          id: g.id,
          title: g.name || 'Wealth Goal',
          current: parseFloat(g.current_amount || '0') || 0,
          target: parseFloat(g.target_amount || '0') || 0,
          targetDate: g.target_date ? String(g.target_date).slice(0, 10) : 'TBD',
          monthly: parseFloat(g.monthly_contribution || '0') || 0,
        }))
      );

      // Documents
      const rawDocs = docRes.status === 'fulfilled'
        ? (Array.isArray(docRes.value) ? docRes.value : docRes.value?.data || [])
        : [];
      setHasDocuments(rawDocs.length > 0);
      setActivities([]);
    } catch {
      // Keep clean zero state if offline
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        setActiveModal('transaction');
      } else if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        setActiveModal('account');
      } else if (e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        setActiveModal('document');
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        setActiveModal('transfer');
      } else if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        setActiveModal('income');
      } else if (e.key === 'Escape') {
        setActiveModal(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleToggleCard = (id: string) => {
    setCards((prev) => prev.map((c) => (c.id === id ? { ...c, visible: !c.visible } : c)));
  };

  const handleResetDefaults = () => setCards(DEFAULT_CARD_CONFIG);
  const isCardVisible = (id: string) => cards.find((c) => c.id === id)?.visible ?? true;

  const handleTriggerAction = (key: string) => {
    if (key === 'account') setActiveModal('account');
    if (key === 'transaction') setActiveModal('transaction');
    if (key === 'investment') setActiveModal('investment');
    if (key === 'budget') setActiveModal('budget');
    if (key === 'goal') setActiveModal('goal');
    if (key === 'document') setActiveModal('document');
  };

  const netWorth = totalAssets - totalLiabilities;
  const goalsSaved = goals.reduce((s, g) => s + g.current, 0);
  const goalsTarget = goals.reduce((s, g) => s + g.target, 0);
  const goalsProgressPct = goalsTarget > 0 ? (goalsSaved / goalsTarget) * 100 : 0;
  const budgetPool = budgets.reduce((s, b) => s + b.allocated, 0);

  const summaryItems: SummaryCardItem[] = [
    {
      id: 'assets',
      label: 'Total Assets',
      termKey: 'assets',
      amount: totalAssets,
      change: totalAssets > 0 ? 'Live' : '0.0%',
      isPositive: true,
      subtitle: `${accountCount} connected account${accountCount === 1 ? '' : 's'}`,
      icon: Landmark,
    },
    {
      id: 'liabilities',
      label: 'Total Liabilities',
      termKey: 'liabilities',
      amount: totalLiabilities,
      change: totalLiabilities > 0 ? 'Live' : '0.0%',
      isPositive: true,
      subtitle: totalLiabilities > 0 ? 'Loans & credit lines' : 'No active debt accounts',
      icon: CreditCard,
    },
    {
      id: 'income',
      label: 'Monthly Inflows',
      explanation: 'Total cash received this month from salary, professional advisory fees, and investment dividends.',
      amount: inflows,
      change: inflows > 0 ? 'Live' : '0.0%',
      isPositive: true,
      subtitle: 'Salary, advisory & dividends',
      icon: ArrowDownRight,
    },
    {
      id: 'expenses',
      label: 'Monthly Outflows',
      explanation: 'Total settled expenditures across all connected bank accounts and cards for the period.',
      amount: outflows,
      change: outflows > 0 ? 'Live' : '0.0%',
      isPositive: true,
      subtitle: budgetPool > 0 ? `${((outflows / budgetPool) * 100).toFixed(1)}% of monthly budget` : '0% of monthly budget',
      icon: Wallet,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-3 border-b border-[#E2E8F0]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
              Executive Financial Overview
            </h1>
            <Badge variant="positive" size="sm" className="gap-1">
              <Sparkles className="w-3 h-3" />
              <span>Real-Time Sync</span>
            </Badge>
          </div>
          <p className="text-xs text-[#64748B] mt-1">
            Consolidated double-entry ledger state and multi-asset wealth intelligence.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Button variant="outline" size="sm" onClick={() => setActiveModal('transaction')} className="gap-1.5" title="Press 'T' anywhere">
            <PlusCircle className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Add Transaction</span>
            <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[9px] font-mono bg-slate-100 text-slate-500 rounded border border-slate-200">T</kbd>
          </Button>

          <Button variant="outline" size="sm" onClick={() => setActiveModal('transfer')} className="gap-1.5" title="Press 'F' anywhere">
            <ArrowRightLeft className="w-3.5 h-3.5 text-blue-400" />
            <span>Transfer</span>
            <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[9px] font-mono bg-slate-100 text-slate-500 rounded border border-slate-200">F</kbd>
          </Button>

          <Button variant="outline" size="sm" onClick={() => setActiveModal('income')} className="gap-1.5" title="Press 'I' anywhere">
            <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
            <span>Salary Split</span>
            <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[9px] font-mono bg-slate-100 text-slate-500 rounded border border-slate-200">I</kbd>
          </Button>

          <Button variant="outline" size="sm" onClick={() => setActiveModal('document')} className="gap-2" title="Press 'D' anywhere">
            <UploadCloud className="w-3.5 h-3.5 text-[#10B981]" />
            <span>Import Statement</span>
            <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[9px] font-mono bg-slate-100 text-slate-500 rounded border border-slate-200">D</kbd>
          </Button>

          <Button variant="primary" size="sm" onClick={() => setActiveModal('account')} className="gap-2" title="Press 'A' anywhere">
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Add Account</span>
            <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[9px] font-mono bg-emerald-700 text-emerald-100 rounded">A</kbd>
          </Button>
        </div>
      </div>

      <DashboardExecutiveSummary
        period={period}
        onPeriodChange={setPeriod}
        onCustomizeClick={() => setIsCustomizeOpen(true)}
        lastUpdatedText="Just now"
        onRefresh={loadDashboardData}
        netWorth={netWorth}
        totalAssets={totalAssets}
        liquidAssets={liquidAssets}
        investedAssets={investedAssets}
        totalLiabilities={totalLiabilities}
        inflows={inflows}
        outflows={outflows}
        goalsSaved={goalsSaved}
        goalsTarget={goalsTarget}
        goalsProgressPct={goalsProgressPct}
      />

      <OnboardingChecklist
        onTriggerAction={handleTriggerAction}
        completion={{
          hasAccounts: accountCount > 0,
          hasTransactions: recentTransactions.length > 0,
          hasInvestments: portfolioValue > 0,
          hasBudgets: budgets.length > 0,
          hasDocuments,
        }}
      />

      {isCardVisible('wealth-trend') && (
        <WealthOverviewCard netWorth={netWorth} inflows={inflows} outflows={outflows} />
      )}

      {isCardVisible('summary-kpis') && <FinancialSummaryCards items={summaryItems} />}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {isCardVisible('cashflow') && <CashFlowChart cashFlowData={cashFlowData} />}
        {isCardVisible('allocation') && (
          <PortfolioAllocationChart
            totalValue={portfolioValue}
            investedCapital={investedCapital}
            realizedPl={realizedPl}
          />
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {isCardVisible('budgets') && <BudgetProgressCard categories={budgets} />}
        {isCardVisible('health') && (
          <FinancialHealthCard
            totalAssets={totalAssets}
            totalLiabilities={totalLiabilities}
            liquidAssets={liquidAssets}
            inflows={inflows}
            outflows={outflows}
            hasHoldings={portfolioValue > 0}
          />
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {isCardVisible('goals') && <FinancialGoalsCard goals={goals} />}
        {isCardVisible('quick-actions') && (
          <QuickActionsCard onTriggerModal={handleTriggerAction} netWorth={netWorth} accountCount={accountCount} />
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {isCardVisible('transactions') && (
          <div className="lg:col-span-2">
            <RecentTransactionsTable transactions={recentTransactions} />
          </div>
        )}
        {isCardVisible('activity') && (
          <div>
            <RecentActivityCard activities={activities} />
          </div>
        )}
      </div>

      <CustomizeDashboardModal
        isOpen={isCustomizeOpen}
        onClose={() => setIsCustomizeOpen(false)}
        cards={cards}
        onToggleCard={handleToggleCard}
        onResetDefaults={handleResetDefaults}
      />

      <AddAccountModal
        isOpen={activeModal === 'account'}
        onClose={() => setActiveModal(null)}
        onAccountAdded={async (newAcc) => {
          if (apiClient.getAuthToken()) {
            try {
              await (apiClient as any).request('/api/v1/accounting/accounts', {
                method: 'POST',
                body: JSON.stringify({
                  account_code: `${1060 + accountCount * 7}-${Date.now().toString().slice(-4)}`,
                  account_name: newAcc.name,
                  account_type: newAcc.type === 'CREDIT_CARD' || newAcc.type === 'LOAN' ? 'LIABILITY' : 'ASSET',
                  currency_code: newAcc.currency || 'INR',
                  description: newAcc.institution,
                }),
              });
              await loadDashboardData();
            } catch {}
          }
        }}
      />

      <AddTransactionModal
        isOpen={activeModal === 'transaction'}
        onClose={() => setActiveModal(null)}
        onTransactionAdded={() => {
          loadDashboardData();
        }}
      />

      <AddInvestmentModal
        isOpen={activeModal === 'investment'}
        onClose={() => setActiveModal(null)}
        onInvestmentAdded={() => loadDashboardData()}
      />

      <CreateBudgetModal
        isOpen={activeModal === 'budget'}
        onClose={() => setActiveModal(null)}
        onBudgetCreated={() => loadDashboardData()}
      />

      <CreateGoalModal
        isOpen={activeModal === 'goal'}
        onClose={() => setActiveModal(null)}
        onGoalCreated={() => loadDashboardData()}
      />

      <UploadDocumentModal isOpen={activeModal === 'document'} onClose={() => setActiveModal(null)} />
      <TransferFundsModal isOpen={activeModal === 'transfer'} onClose={() => setActiveModal(null)} />
      <RecordIncomeModal isOpen={activeModal === 'income'} onClose={() => setActiveModal(null)} />
    </div>
  );
}
