import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { theme, useTheme } from '../theme';
import { formatINR } from '../formatters';
import { BankAccount, Transaction, UpcomingObligation } from '../types';
import { analyticsService, cashService } from '../api/domainServices';

interface AnalyticsScreenProps {
  onBack: () => void;
  onShowToast?: (msg: string) => void;
  monthlyInflows?: number;
  monthlyOutflows?: number;
  transactions?: Transaction[];
  accounts?: BankAccount[];
}

type Cadence = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

const CATEGORY_COLORS = ['#3B82F6', '#10B981', '#EC4899', '#F59E0B', '#8B5CF6', '#6366F1'];

function getDynamicPeriodLabel(cadence: Cadence): string {
  const now = new Date();
  if (cadence === 'DAILY') {
    return `Today (${now.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })})`;
  }
  if (cadence === 'WEEKLY') {
    return 'Current 7-Day Window';
  }
  if (cadence === 'MONTHLY') {
    return now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }
  return `FY ${now.getFullYear()}-${String((now.getFullYear() + 1) % 100).padStart(2, '0')} (YTD)`;
}

export const AnalyticsScreen: React.FC<AnalyticsScreenProps> = ({
  onBack,
  onShowToast,
  monthlyInflows = 0,
  monthlyOutflows = 0,
  transactions = [],
  accounts = [],
}) => {
  const { isDark } = useTheme();
  const cardBg = isDark ? '#111827' : '#FFFFFF';
  const borderColor = isDark ? '#1E293B' : '#E2E8F0';
  const canvasBg = isDark ? '#0B0F19' : '#F8FAFC';
  const textPrimary = isDark ? '#F8FAFC' : '#0F172A';
  const textSecondary = isDark ? '#94A3B8' : '#64748B';

  const [cadence, setCadence] = useState<Cadence>('MONTHLY');
  const [backendData, setBackendData] = useState<any>(null);
  const [recurringRules, setRecurringRules] = useState<UpcomingObligation[]>([]);

  // "What-If" Wealth Compounding Simulator State
  const [simBoost, setSimBoost] = useState<number>(5000);
  const [simYears, setSimYears] = useState<number>(10);
  const [simCagr, setSimCagr] = useState<number>(12);

  // SIP Future Value formula: P * ((1+r)^n - 1)/r * (1+r)
  const simR = (simCagr / 100) / 12;
  const simN = simYears * 12;
  const simFutureValue = Math.round(
    simBoost * ((Math.pow(1 + simR, simN) - 1) / simR) * (1 + simR)
  );
  const simTotalInvested = simBoost * simN;
  const simWealthGain = simFutureValue - simTotalInvested;
  const simMultiplier = (simFutureValue / (simTotalInvested || 1)).toFixed(1);

  useEffect(() => {
    let isMounted = true;
    async function fetchAnalytics() {
      try {
        const [res, rules] = await Promise.all([
          analyticsService.fetchCadenceSpend(cadence),
          cashService.fetchRecurringRules(),
        ]);
        if (isMounted) {
          if (res) setBackendData(res);
          if (Array.isArray(rules)) setRecurringRules(rules);
        }
      } catch {
        // Fallback
      }
    }
    fetchAnalytics();
    return () => { isMounted = false; };
  }, [cadence]);

  const backendExpenses = backendData?.summary?.total_expenses
    ? parseFloat(backendData.summary.total_expenses)
    : 0;
  const totalSpend =
    monthlyOutflows > 0 && cadence === 'MONTHLY'
      ? monthlyOutflows
      : Number.isFinite(backendExpenses) && backendExpenses > 0
      ? backendExpenses
      : cadence === 'YEARLY'
      ? monthlyOutflows * 12
      : cadence === 'WEEKLY'
      ? Math.round(monthlyOutflows / 4)
      : cadence === 'DAILY'
      ? Math.round(monthlyOutflows / 30)
      : 0;

  const hasSpend = totalSpend > 0;
  const ceiling = hasSpend
    ? (backendData?.summary?.ceiling ? parseFloat(backendData.summary.ceiling) : Math.round(totalSpend * 1.25))
    : 0;
  const previousSpend = hasSpend ? parseFloat(backendData?.summary?.previous_spend || '0') || 0 : 0;
  const periodLabel = getDynamicPeriodLabel(cadence);
  const needs = hasSpend ? (backendData?.summary?.needs ? parseFloat(backendData.summary.needs) : Math.round(totalSpend * 0.5)) : 0;
  const wants = hasSpend ? (backendData?.summary?.wants ? parseFloat(backendData.summary.wants) : Math.round(totalSpend * 0.3)) : 0;
  const investments = hasSpend ? (backendData?.summary?.investments ? parseFloat(backendData.summary.investments) : Math.round(totalSpend * 0.2)) : 0;
  const dailyBurn = cadence === 'DAILY' ? totalSpend : Math.round(totalSpend / 30);

  const data = {
    totalSpend,
    ceiling,
    previousSpend,
    periodLabel,
    needs,
    wants,
    investments,
    dailyBurn,
  };

  // Safe percentage helpers that never produce NaN when totalSpend or ceiling is 0
  const ceilingPct = data.ceiling > 0 ? Math.min(100, (data.totalSpend / data.ceiling) * 100) : 0;
  const needsPct = data.totalSpend > 0 ? Math.round((data.needs / data.totalSpend) * 100) : 0;
  const wantsPct = data.totalSpend > 0 ? Math.round((data.wants / data.totalSpend) * 100) : 0;
  const investPct = data.totalSpend > 0 ? Math.round((data.investments / data.totalSpend) * 100) : 0;

  const totalLiquidCash = accounts
    .filter((a) => a.category === 'ASSET')
    .reduce((sum, a) => sum + Math.max(0, a.balance), 0);
  const monthlyBurnRef = cadence === 'MONTHLY' ? totalSpend : monthlyOutflows;
  const runwayMonths = monthlyBurnRef > 0 ? (totalLiquidCash / monthlyBurnRef).toFixed(1) : '0.0';

  const netIncomeBase = Math.max(monthlyInflows, data.totalSpend + data.investments);
  const savingsRate =
    netIncomeBase > 0 && monthlyInflows > 0
      ? Math.max(0, Math.round(((monthlyInflows - monthlyOutflows) / monthlyInflows) * 100))
      : data.totalSpend + data.investments > 0
      ? Math.round((data.investments / (data.totalSpend + data.investments)) * 100)
      : 0;

  const deltaVsPriorText =
    previousSpend > 0
      ? `${(((data.totalSpend - previousSpend) / previousSpend) * 100).toFixed(1)}% vs Prior`
      : hasSpend
      ? 'Current Cycle'
      : 'No Prior Spend';

  const liveCategories = useMemo(() => {
    const debits = transactions.filter((t) => t.type === 'DEBIT');
    if (debits.length === 0) return [];
    const grouped = new Map<string, number>();
    let grandTotal = 0;
    for (const tx of debits) {
      const cat = tx.category || 'General';
      grouped.set(cat, (grouped.get(cat) || 0) + tx.amount);
      grandTotal += tx.amount;
    }
    return Array.from(grouped.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, amount], idx) => ({
        name,
        amount,
        pct: grandTotal > 0 ? Math.round((amount / grandTotal) * 1000) / 10 : 0,
        color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
      }));
  }, [transactions]);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: canvasBg }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backButton} onPress={onBack} activeOpacity={0.7}>
          <Text style={[styles.backArrow, { color: isDark ? '#60A5FA' : '#2563EB' }]}>‹</Text>
          <Text style={[styles.backLabel, { color: isDark ? '#60A5FA' : '#2563EB' }]}>Overview</Text>
        </TouchableOpacity>
        <Text style={[styles.screenTitle, { color: textPrimary }]}>Cash Flow & Spend Analytics</Text>
        <View style={styles.topRightBadge}>
          <Text style={styles.topRightBadgeText}>REAL-TIME</Text>
        </View>
      </View>

      {/* Cadence Selector Tabs */}
      <View style={[styles.cadencePillsRow, { backgroundColor: cardBg, borderColor }]}>
        {(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'] as Cadence[]).map((c) => {
          const isSelected = cadence === c;
          return (
            <TouchableOpacity
              key={c}
              style={[styles.cadencePill, isSelected && styles.cadencePillActive]}
              onPress={() => setCadence(c)}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.cadencePillText,
                  isSelected && styles.cadencePillTextActive,
                ]}
              >
                {c}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Spend Executive KPI Card */}
      <View style={[styles.heroCard, { backgroundColor: cardBg, borderColor }]}>
        <View style={styles.heroHeaderRow}>
          <View>
            <Text style={[styles.heroEyebrow, { color: textSecondary }]}>OUTFLOWS ({data.periodLabel})</Text>
            <Text style={[styles.heroAmount, { color: textPrimary }]}>{formatINR(data.totalSpend)}</Text>
          </View>
          <View style={styles.diffBadge}>
            <Text style={styles.diffBadgeText}>{deltaVsPriorText}</Text>
          </View>
        </View>

        {/* Budget Ceiling Bar */}
        <View style={styles.ceilingContainer}>
          <View style={styles.ceilingLabelsRow}>
            <Text style={[styles.ceilingLabel, { color: textSecondary }]}>Spend vs Budget Ceiling</Text>
            <Text style={[styles.ceilingValues, { color: textPrimary }]}>
              {formatINR(data.totalSpend)} / {formatINR(data.ceiling)}
            </Text>
          </View>
          <View style={styles.ceilingTrack}>
            <View
              style={[
                styles.ceilingFill,
                { width: `${ceilingPct}%` },
              ]}
            />
          </View>
          <Text style={[styles.ceilingRemaining, { color: textSecondary }]}>
            {formatINR(Math.max(0, data.ceiling - data.totalSpend))} budget buffer remaining
          </Text>
        </View>

        {/* Burn Rate & Runway Indicators */}
        <View style={[styles.burnRow, { borderTopColor: borderColor }]}>
          <View style={styles.burnCol}>
            <Text style={[styles.burnLabel, { color: textSecondary }]}>Daily Burn Rate</Text>
            <Text style={[styles.burnValue, { color: textPrimary }]}>{formatINR(data.dailyBurn)}/day</Text>
          </View>
          <View style={styles.burnDivider} />
          <View style={styles.burnCol}>
            <Text style={[styles.burnLabel, { color: textSecondary }]}>Net Savings Rate</Text>
            <Text style={styles.burnValueGreen}>{savingsRate}%</Text>
          </View>
          <View style={styles.burnDivider} />
          <View style={styles.burnCol}>
            <Text style={[styles.burnLabel, { color: textSecondary }]}>Cash Runway</Text>
            <Text style={styles.burnValueBlue}>{runwayMonths} Mos</Text>
          </View>
        </View>
      </View>

      {/* 50 / 30 / 20 Framework Card */}
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionHeading, { color: textSecondary }]}>50 / 30 / 20 BUDGET ALLOCATION RULE</Text>
        <Text style={[styles.sectionSub, { color: textSecondary }]}>Wealth Health Audit</Text>
      </View>

      <View style={[styles.frameworkCard, { backgroundColor: cardBg, borderColor }]}>
        {/* Needs (Target 50%) */}
        <View style={styles.ruleItem}>
          <View style={styles.ruleItemTop}>
            <View style={styles.ruleLabelCol}>
              <Text style={[styles.ruleTitle, { color: textPrimary }]}>Needs & Fixed Living</Text>
              <Text style={[styles.ruleTargetText, { color: textSecondary }]}>Target: 50% max</Text>
            </View>
            <View style={styles.ruleValueCol}>
              <Text style={[styles.ruleValueText, { color: textPrimary }]}>{formatINR(data.needs)}</Text>
              <Text style={styles.rulePctWarning}>
                {needsPct}% of total
              </Text>
            </View>
          </View>
          <View style={styles.ruleTrack}>
            <View
              style={[
                styles.ruleFillBlue,
                { width: `${Math.min(100, needsPct)}%` },
              ]}
            />
          </View>
        </View>

        {/* Wants (Target 30%) */}
        <View style={styles.ruleItem}>
          <View style={styles.ruleItemTop}>
            <View style={styles.ruleLabelCol}>
              <Text style={[styles.ruleTitle, { color: textPrimary }]}>Wants & Lifestyle</Text>
              <Text style={[styles.ruleTargetText, { color: textSecondary }]}>Target: 30% max</Text>
            </View>
            <View style={styles.ruleValueCol}>
              <Text style={[styles.ruleValueText, { color: textPrimary }]}>{formatINR(data.wants)}</Text>
              <Text style={styles.rulePctSuccess}>
                {wantsPct}% {wantsPct <= 30 ? '(Under target)' : '(Above target)'}
              </Text>
            </View>
          </View>
          <View style={styles.ruleTrack}>
            <View
              style={[
                styles.ruleFillPink,
                { width: `${Math.min(100, wantsPct)}%` },
              ]}
            />
          </View>
        </View>

        {/* Investments (Target 20%) */}
        <View style={styles.ruleItem}>
          <View style={styles.ruleItemTop}>
            <View style={styles.ruleLabelCol}>
              <Text style={[styles.ruleTitle, { color: textPrimary }]}>Investments & Long-Term SIPs</Text>
              <Text style={[styles.ruleTargetText, { color: textSecondary }]}>Target: 20% min</Text>
            </View>
            <View style={styles.ruleValueCol}>
              <Text style={[styles.ruleValueText, { color: textPrimary }]}>{formatINR(data.investments)}</Text>
              <Text style={styles.rulePctSuccess}>
                {investPct}% {investPct >= 20 ? '(On target)' : '(Grow SIPs)'}
              </Text>
            </View>
          </View>
          <View style={styles.ruleTrack}>
            <View
              style={[
                styles.ruleFillGreen,
                { width: `${Math.min(100, investPct)}%` },
              ]}
            />
          </View>
        </View>
      </View>

      {/* Category Spend Distribution */}
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionHeading, { color: textSecondary }]}>SPENDING BY CATEGORY</Text>
        <Text style={[styles.sectionSub, { color: textSecondary }]}>{liveCategories.length} categories</Text>
      </View>

      <View style={[styles.categoryCard, { backgroundColor: cardBg, borderColor }]}>
        {liveCategories.length === 0 ? (
          <View style={{ paddingVertical: 20, alignItems: 'center' }}>
            <Text style={{ fontSize: 12, color: textSecondary, textAlign: 'center' }}>
              No expenses recorded in this period. Log transactions to see category distribution.
            </Text>
          </View>
        ) : (
          liveCategories.map((cat, i) => (
            <View key={cat.name} style={[styles.catRow, i > 0 && styles.catRowBorder]}>
              <View style={styles.catLeft}>
                <View style={[styles.catColorDot, { backgroundColor: cat.color }]} />
                <View>
                  <Text style={[styles.catName, { color: textPrimary }]}>{cat.name}</Text>
                  <Text style={[styles.catPct, { color: textSecondary }]}>{cat.pct}% of total</Text>
                </View>
              </View>
              <Text style={[styles.catAmount, { color: textPrimary }]}>{formatINR(cat.amount)}</Text>
            </View>
          ))
        )}
      </View>

      {/* Top Recurring Fixed Outflows */}
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionHeading, { color: textSecondary }]}>RECURRING COMMITMENTS & SUBSCRIPTIONS</Text>
        <Text style={[styles.sectionSub, { color: textSecondary }]}>{recurringRules.length} Auto-debits</Text>
      </View>

      <View style={[styles.recurringCard, { backgroundColor: cardBg, borderColor }]}>
        {recurringRules.length === 0 ? (
          <View style={{ paddingVertical: 20, alignItems: 'center' }}>
            <Text style={{ fontSize: 12, color: textSecondary, textAlign: 'center' }}>
              No recurring auto-debit rules or subscription commitments active.
            </Text>
          </View>
        ) : (
          recurringRules.map((item, i) => (
          <View key={item.id} style={[styles.recRow, i > 0 && styles.recRowBorder]}>
            <View style={styles.recIconBox}>
              <Text style={styles.recIcon}>🔄</Text>
            </View>
            <View style={styles.recContentCol}>
              <View style={styles.recTitleRow}>
                <Text style={[styles.recName, { color: textPrimary }]}>{item.title}</Text>
                <Text style={[styles.recAmount, { color: textPrimary }]}>{formatINR(item.amount)}</Text>
              </View>
              <View style={styles.recSubRow}>
                <Text style={[styles.recCadence, { color: textSecondary }]}>{item.category}</Text>
                <Text style={[styles.recDate, { color: textSecondary }]}>{item.dueDate}</Text>
              </View>
            </View>
          </View>
        )))}
      </View>

      {/* "What-If" Wealth Compounding Simulator Card */}
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionHeading, { color: textSecondary }]}>WHAT-IF WEALTH COMPOUNDING SIMULATOR</Text>
        <Text style={[styles.sectionSub, { color: textSecondary }]}>Long-Term Alpha</Text>
      </View>

      <View style={[styles.simulatorCard, { backgroundColor: cardBg, borderColor }]}>
        <View style={styles.simTopRow}>
          <Text style={styles.simBadgeIcon}>🌱</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.simCardTitle}>Compound Interest Accelerator</Text>
            <Text style={styles.simCardSubtitle}>
              Model the exponential power of cutting minor spends into long-term SIP investments.
            </Text>
          </View>
        </View>

        {/* 1. Monthly Boost Chips */}
        <Text style={styles.simLabel}>MONTHLY SIP CONTRIBUTION BOOST</Text>
        <View style={styles.simChipsRow}>
          {[2500, 5000, 10000, 25000].map((amt) => {
            const isSelected = simBoost === amt;
            return (
              <TouchableOpacity
                key={amt}
                style={[styles.simChip, isSelected && styles.simChipActive]}
                onPress={() => setSimBoost(amt)}
                activeOpacity={0.7}
              >
                <Text style={[styles.simChipText, isSelected && styles.simChipTextActive]}>
                  +{formatINR(amt)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* 2. Horizon Chips */}
        <View style={styles.simDoubleRow}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={styles.simLabel}>HORIZON</Text>
            <View style={styles.simChipsRowSmall}>
              {[5, 10, 15, 20].map((yrs) => {
                const isSelected = simYears === yrs;
                return (
                  <TouchableOpacity
                    key={yrs}
                    style={[styles.simChipSmall, isSelected && styles.simChipSmallActive]}
                    onPress={() => setSimYears(yrs)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.simChipTextSmall, isSelected && styles.simChipTextSmallActive]}>
                      {yrs}Y
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* 3. Expected CAGR */}
          <View style={{ flex: 1 }}>
            <Text style={styles.simLabel}>ANNUAL CAGR</Text>
            <View style={styles.simChipsRowSmall}>
              {[10, 12, 15].map((rate) => {
                const isSelected = simCagr === rate;
                return (
                  <TouchableOpacity
                    key={rate}
                    style={[styles.simChipSmall, isSelected && styles.simChipSmallActive]}
                    onPress={() => setSimCagr(rate)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.simChipTextSmall, isSelected && styles.simChipTextSmallActive]}>
                      {rate}%
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>

        {/* Projected Result Box */}
        <View style={styles.simResultBox}>
          <View style={styles.simResultHeader}>
            <Text style={styles.simResultEyebrow}>PROJECTED WEALTH CORPUS ({simYears} YEARS)</Text>
            <View style={styles.simMultiplierBadge}>
              <Text style={styles.simMultiplierText}>{simMultiplier}x Growth</Text>
            </View>
          </View>
          <Text style={styles.simCorpusValue}>{formatINR(simFutureValue)}</Text>

          <View style={styles.simBreakdownRow}>
            <View style={styles.simBreakdownCol}>
              <Text style={styles.simBreakdownLabel}>Total Invested</Text>
              <Text style={styles.simBreakdownVal}>{formatINR(simTotalInvested)}</Text>
            </View>
            <View style={styles.simBreakdownDivider} />
            <View style={styles.simBreakdownCol}>
              <Text style={styles.simBreakdownLabel}>Pure Compounding Alpha</Text>
              <Text style={styles.simBreakdownValGreen}>+{formatINR(simWealthGain)}</Text>
            </View>
          </View>
        </View>

        <Text style={styles.simFootnote}>
          💡 Investing +{formatINR(simBoost)}/month at {simCagr}% CAGR yields a {formatINR(simFutureValue)} reserve in {simYears} years.
        </Text>
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
    marginBottom: 16,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingRight: 8,
  },
  backArrow: {
    fontSize: 22,
    color: theme.colors.primary,
    fontWeight: '700',
    marginTop: -2,
  },
  backLabel: {
    fontSize: 14,
    color: theme.colors.primary,
    fontWeight: '600',
  },
  screenTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  topRightBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: theme.colors.primaryAlpha10,
    borderWidth: 1,
    borderColor: theme.colors.primary,
  },
  topRightBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  cadencePillsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  cadencePill: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: theme.colors.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  cadencePillActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  cadencePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.textSecondary,
  },
  cadencePillTextActive: {
    color: theme.colors.textWhite,
  },
  heroCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 20,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  heroEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.textTertiary,
    letterSpacing: 0.8,
  },
  heroAmount: {
    fontSize: 28,
    fontWeight: '800',
    color: theme.colors.textPrimary,
    marginTop: 4,
    letterSpacing: -0.5,
  },
  diffBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  diffBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  ceilingContainer: {
    backgroundColor: theme.colors.surfaceElevated,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
  },
  ceilingLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  ceilingLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.textSecondary,
  },
  ceilingValues: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  ceilingTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.colors.borderLight,
    overflow: 'hidden',
    marginBottom: 6,
  },
  ceilingFill: {
    height: '100%',
    backgroundColor: theme.colors.primary,
    borderRadius: 3,
  },
  ceilingRemaining: {
    fontSize: 10,
    fontWeight: '600',
    color: theme.colors.primaryDark,
  },
  burnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  burnCol: {
    flex: 1,
    alignItems: 'center',
  },
  burnDivider: {
    width: 1,
    height: 28,
    backgroundColor: theme.colors.borderLight,
  },
  burnLabel: {
    fontSize: 10,
    color: theme.colors.textTertiary,
    fontWeight: '500',
    marginBottom: 2,
  },
  burnValue: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  burnValueGreen: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  burnValueBlue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2563EB',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    marginTop: 4,
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.textTertiary,
    letterSpacing: 0.8,
  },
  sectionSub: {
    fontSize: 11,
    color: theme.colors.textSecondary,
  },
  frameworkCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 20,
    gap: 14,
  },
  ruleItem: {
    gap: 6,
  },
  ruleItemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  ruleLabelCol: {
    gap: 2,
  },
  ruleTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  ruleTargetText: {
    fontSize: 10,
    color: theme.colors.textTertiary,
  },
  ruleValueCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  ruleValueText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  rulePctWarning: {
    fontSize: 10,
    fontWeight: '600',
    color: '#D97706',
  },
  rulePctSuccess: {
    fontSize: 10,
    fontWeight: '600',
    color: theme.colors.primary,
  },
  ruleTrack: {
    height: 5,
    borderRadius: 2.5,
    backgroundColor: theme.colors.surfaceElevated,
    overflow: 'hidden',
  },
  ruleFillBlue: {
    height: '100%',
    backgroundColor: '#3B82F6',
    borderRadius: 2.5,
  },
  ruleFillPink: {
    height: '100%',
    backgroundColor: '#EC4899',
    borderRadius: 2.5,
  },
  ruleFillGreen: {
    height: '100%',
    backgroundColor: theme.colors.primary,
    borderRadius: 2.5,
  },
  categoryCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  catRowBorder: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  catLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  catColorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  catName: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.textPrimary,
  },
  catPct: {
    fontSize: 10,
    color: theme.colors.textTertiary,
    marginTop: 1,
  },
  catAmount: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  recurringCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  recRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
  },
  recRowBorder: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  recIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: theme.colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recIcon: {
    fontSize: 16,
  },
  recContentCol: {
    flex: 1,
  },
  recTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  recName: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  recAmount: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.danger,
  },
  recSubRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  recCadence: {
    fontSize: 10,
    color: theme.colors.textSecondary,
  },
  recDate: {
    fontSize: 10,
    fontWeight: '600',
    color: theme.colors.primary,
  },
  simulatorCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 20,
  },
  simTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 16,
  },
  simBadgeIcon: {
    fontSize: 24,
    marginTop: 2,
  },
  simCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: theme.colors.textPrimary,
    marginBottom: 4,
  },
  simCardSubtitle: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    lineHeight: 16,
  },
  simLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.colors.textSecondary,
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  simChipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  simChip: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: theme.colors.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  simChipActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  simChipText: {
    fontSize: 11,
    fontWeight: '800',
    color: theme.colors.textSecondary,
  },
  simChipTextActive: {
    color: theme.colors.textWhite,
  },
  simDoubleRow: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  simChipsRowSmall: {
    flexDirection: 'row',
    gap: 6,
  },
  simChipSmall: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: theme.colors.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  simChipSmallActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  simChipTextSmall: {
    fontSize: 11,
    fontWeight: '800',
    color: theme.colors.textSecondary,
  },
  simChipTextSmallActive: {
    color: theme.colors.textWhite,
  },
  simResultBox: {
    backgroundColor: theme.colors.surfaceElevated,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 12,
  },
  simResultHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  simResultEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.colors.textSecondary,
    letterSpacing: 0.5,
  },
  simMultiplierBadge: {
    backgroundColor: '#059669',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  simMultiplierText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  simCorpusValue: {
    fontSize: 24,
    fontWeight: '900',
    color: theme.colors.textPrimary,
    marginBottom: 12,
    letterSpacing: -0.5,
  },
  simBreakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  simBreakdownCol: {
    flex: 1,
  },
  simBreakdownLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: theme.colors.textSecondary,
    marginBottom: 2,
  },
  simBreakdownVal: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  simBreakdownDivider: {
    width: 1,
    height: 24,
    backgroundColor: theme.colors.borderLight,
    marginHorizontal: 12,
  },
  simBreakdownValGreen: {
    fontSize: 13,
    fontWeight: '800',
    color: '#10B981',
  },
  simFootnote: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    lineHeight: 16,
    fontStyle: 'italic',
  },
});

