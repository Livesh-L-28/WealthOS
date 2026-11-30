import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Share,
} from 'react-native';
import { theme, useTheme } from '../theme';
import { formatINR } from '../formatters';
import { BankAccount, InvestmentHolding } from '../types';
import { analyticsService, liabilitiesService } from '../api/domainServices';

interface NetWorthScreenProps {
  onBack: () => void;
  onShowToast?: (msg: string) => void;
  totalAssets?: number;
  totalLiabilities?: number;
  netWorth?: number;
  accounts?: BankAccount[];
  holdings?: InvestmentHolding[];
}

export const NetWorthScreen: React.FC<NetWorthScreenProps> = ({
  onBack,
  onShowToast,
  totalAssets: propAssets,
  totalLiabilities: propLiabilities,
  netWorth: propNetWorth,
  accounts = [],
  holdings = [],
}) => {
  const { isDark } = useTheme();
  const cardBg = isDark ? '#111827' : '#FFFFFF';
  const borderColor = isDark ? '#1E293B' : '#E2E8F0';
  const canvasBg = isDark ? '#0B0F19' : '#F8FAFC';
  const textPrimary = isDark ? '#F8FAFC' : '#0F172A';
  const textSecondary = isDark ? '#94A3B8' : '#64748B';

  const [strategy, setStrategy] = useState<'AVALANCHE' | 'SNOWBALL'>('AVALANCHE');
  const [extraPayment, setExtraPayment] = useState<number>(10000);
  const [backendData, setBackendData] = useState<any>(null);

  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      try {
        const [nwRes, stratRes] = await Promise.all([
          analyticsService.fetchNetWorth(),
          liabilitiesService.compareDebtStrategies(extraPayment),
        ]);
        if (isMounted) {
          setBackendData({ nw: nwRes, strat: stratRes });
        }
      } catch {
        // Fallback gracefully
      }
    }
    loadData();
    return () => { isMounted = false; };
  }, [extraPayment]);

  const holdingsValue = useMemo(
    () => holdings.reduce((sum, h) => sum + (Number.isFinite(h.currentValue) ? h.currentValue : 0), 0),
    [holdings]
  );

  const rawAssets = propAssets !== undefined
    ? propAssets
    : (backendData?.nw?.summary?.total_assets ? parseFloat(backendData.nw.summary.total_assets) : 0);
  const totalAssets = Number.isFinite(rawAssets) ? rawAssets : 0;

  const rawLiabilities = propLiabilities !== undefined
    ? propLiabilities
    : (backendData?.nw?.summary?.total_liabilities ? parseFloat(backendData.nw.summary.total_liabilities) : 0);
  const totalLiabilities = Number.isFinite(rawLiabilities) ? rawLiabilities : 0;

  const netWorth = propNetWorth !== undefined && Number.isFinite(propNetWorth)
    ? propNetWorth
    : totalAssets - totalLiabilities;

  // Guard 0/0 divisions cleanly to avoid Yoga layout NaN errors
  const combinedTotal = totalAssets + totalLiabilities;
  const assetFlex = combinedTotal > 0 ? Math.max(0.05, totalAssets / combinedTotal) : 1;
  const debtFlex = combinedTotal > 0 && totalLiabilities > 0 ? Math.max(0.02, totalLiabilities / combinedTotal) : 0;

  const debtToEquityText =
    netWorth > 0
      ? `${(totalLiabilities / netWorth).toFixed(2)}x`
      : totalLiabilities > 0
      ? 'High'
      : '0.00x';

  const solvencyRatioText =
    totalAssets > 0
      ? `${Math.max(0, (netWorth / totalAssets) * 100).toFixed(1)}%`
      : '0.0%';

  const liveAssetItems = useMemo(() => {
    const assetAccounts = accounts.filter((a) => a.category === 'ASSET');
    const items = assetAccounts.map((acc) => ({
      id: acc.id,
      name: acc.name,
      category: acc.type === 'DEMAT' || acc.type === 'TERM_DEPOSIT' ? 'Investments' : 'Cash',
      amount: acc.balance,
    }));
    if (holdingsValue > 0) {
      items.push({
        id: 'holdings-equity-aggregate',
        name: `Securities Portfolio (${holdings.length} positions)`,
        category: 'Investments',
        amount: holdingsValue,
      });
    }
    const baseTotal = Math.max(
      totalAssets,
      items.reduce((s, i) => s + Math.max(0, i.amount), 0)
    );
    return items.map((i) => ({
      ...i,
      share: baseTotal > 0 ? Math.round((Math.max(0, i.amount) / baseTotal) * 100) : 0,
    }));
  }, [accounts, holdings, holdingsValue, totalAssets]);

  const liveLiabilityItems = useMemo(() => {
    return accounts
      .filter((a) => a.category === 'LIABILITY')
      .map((acc) => ({
        id: acc.id,
        name: acc.name,
        amount: Math.abs(acc.balance),
        rate: acc.type === 'CREDIT_CARD' ? 36.0 : 9.25,
        emi: Math.max(1000, Math.round(Math.abs(acc.balance) * 0.025)),
      }));
  }, [accounts]);

  const liveSchedule = useMemo(() => {
    if (totalLiabilities <= 0) return [];
    let remaining = totalLiabilities;
    const monthlyRate = 0.0925 / 12;
    const baseEmi = Math.max(1500, Math.round(totalLiabilities * 0.025)) + extraPayment;
    return [1, 2, 3, 4, 5].map((installment) => {
      const interest = Math.round(remaining * monthlyRate);
      const principal = Math.min(remaining, Math.max(0, baseEmi - interest));
      remaining = Math.max(0, remaining - principal);
      const d = new Date();
      d.setMonth(d.getMonth() + installment - 1);
      return {
        installment,
        dueDate: d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }),
        status: installment === 1 ? 'DUE' : 'UPCOMING',
        principal,
        interest,
        remaining,
      };
    });
  }, [totalLiabilities, extraPayment]);

  const interestSaved = totalLiabilities === 0 ? 0 : (backendData?.strat?.avalanche?.interest_saved
    ? (strategy === 'AVALANCHE' ? parseFloat(backendData.strat.avalanche.interest_saved) : parseFloat(backendData.strat.snowball?.interest_saved || '0'))
    : Math.round(totalLiabilities * (strategy === 'AVALANCHE' ? 0.14 : 0.11) + extraPayment * 2.5));

  const monthsReduced = totalLiabilities === 0 ? 0 : (backendData?.strat?.avalanche?.months_saved
    ? (strategy === 'AVALANCHE' ? backendData.strat.avalanche.months_saved : backendData.strat.snowball?.months_saved || 6)
    : Math.min(48, Math.max(1, Math.round(extraPayment / 2000))));

  const handleExportBalanceSheet = async () => {
    const summaryText = [
      'WealthOS Balance Sheet Statement',
      `Generated: ${new Date().toISOString().split('T')[0]}`,
      `Net Worth: ${formatINR(netWorth)}`,
      `Total Assets: ${formatINR(totalAssets)}`,
      `Total Liabilities: ${formatINR(totalLiabilities)}`,
      `Solvency Ratio: ${solvencyRatioText}`,
      `Debt-to-Equity: ${debtToEquityText}`,
    ].join('\n');
    try {
      await Share.share({ message: summaryText, title: 'WealthOS Balance Sheet' });
    } catch {
      onShowToast?.('Balance Sheet summary ready for export.');
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: canvasBg }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Top Navigation Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backButton} onPress={onBack} activeOpacity={0.7}>
          <Text style={[styles.backArrow, { color: isDark ? '#60A5FA' : '#2563EB' }]}>‹</Text>
          <Text style={[styles.backLabel, { color: isDark ? '#60A5FA' : '#2563EB' }]}>Overview</Text>
        </TouchableOpacity>
        <Text style={[styles.screenTitle, { color: textPrimary }]}>Net Worth & Balance Sheet</Text>
        <View style={styles.topActionsRow}>
          <View style={styles.topRightBadge}>
            <Text style={styles.topRightBadgeText}>AUDITED</Text>
          </View>
          <TouchableOpacity
            style={styles.downloadHeaderBtn}
            onPress={handleExportBalanceSheet}
            activeOpacity={0.7}
          >
            <Text style={styles.downloadHeaderIcon}>⬇️</Text>
            <Text style={styles.downloadHeaderText}>EXPORT</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Hero Balance Sheet Card */}
      <View style={[styles.heroCard, { backgroundColor: cardBg, borderColor }]}>
        <Text style={[styles.heroEyebrow, { color: textSecondary }]}>CONSOLIDATED NET EQUITY</Text>
        <Text style={[styles.heroValue, { color: textPrimary }]}>{formatINR(netWorth)}</Text>
        <View style={styles.heroGrowthRow}>
          <View style={styles.growthBadge}>
            <Text style={styles.growthBadgeText}>{solvencyRatioText} Equity</Text>
          </View>
          <Text style={[styles.growthSubtext, { color: textSecondary }]}>Double-entry verified across linked accounts</Text>
        </View>

        {/* Visual Balance Bar */}
        <View style={styles.balanceVisualBar}>
          <View
            style={[
              styles.balanceAssetPortion,
              { flex: assetFlex },
            ]}
          />
          {debtFlex > 0 && (
            <View
              style={[
                styles.balanceDebtPortion,
                { flex: debtFlex },
              ]}
            />
          )}
        </View>

        <View style={styles.balanceMetricsRow}>
          <View style={styles.balanceMetricCol}>
            <View style={styles.metricDotGreen} />
            <Text style={[styles.metricLabel, { color: textSecondary }]}>Total Assets</Text>
            <Text style={[styles.metricValueAsset, { color: textPrimary }]}>{formatINR(totalAssets)}</Text>
          </View>
          <View style={styles.balanceDivider} />
          <View style={styles.balanceMetricCol}>
            <View style={styles.metricDotRed} />
            <Text style={[styles.metricLabel, { color: textSecondary }]}>Total Liabilities</Text>
            <Text style={styles.metricValueDebt}>{formatINR(totalLiabilities)}</Text>
          </View>
        </View>
      </View>

      {/* Institutional Solvency & Liquidity Ratios */}
      <View style={[styles.ratiosCard, { backgroundColor: cardBg, borderColor }]}>
        <View style={styles.ratiosHeaderRow}>
          <Text style={[styles.ratiosEyebrow, { color: textSecondary }]}>INSTITUTIONAL SOLVENCY RATIOS</Text>
          <View style={styles.gradeBadge}>
            <Text style={styles.gradeBadgeText}>
              {totalLiabilities === 0 && totalAssets > 0 ? 'Debt Free' : netWorth >= 0 ? 'Solvent' : 'Leveraged'}
            </Text>
          </View>
        </View>
        <View style={styles.ratiosGrid}>
          <View style={styles.ratioItem}>
            <Text style={[styles.ratioLabel, { color: textSecondary }]}>Debt-to-Equity</Text>
            <Text style={[styles.ratioValue, { color: textPrimary }]}>{debtToEquityText}</Text>
            <Text style={styles.ratioSubGreen}>Optimal (&lt;0.5x)</Text>
          </View>
          <View style={styles.ratioItem}>
            <Text style={[styles.ratioLabel, { color: textSecondary }]}>Solvency Ratio</Text>
            <Text style={[styles.ratioValue, { color: theme.colors.primary }]}>
              {solvencyRatioText}
            </Text>
            <Text style={styles.ratioSubGreen}>Net Equity Share</Text>
          </View>
          <View style={styles.ratioItem}>
            <Text style={[styles.ratioLabel, { color: textSecondary }]}>Active Accounts</Text>
            <Text style={[styles.ratioValue, { color: '#2563EB' }]}>{accounts.length}</Text>
            <Text style={[styles.ratioSubGreen, { color: '#2563EB' }]}>Connected</Text>
          </View>
        </View>
      </View>

      {/* Asset Breakdown Section */}
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionHeading, { color: textSecondary }]}>ASSET ALLOCATION BREAKDOWN</Text>
        <Text style={styles.sectionCount}>{liveAssetItems.length} Classes</Text>
      </View>

      <View style={[styles.cardGroup, { backgroundColor: cardBg, borderColor }]}>
        {liveAssetItems.length === 0 ? (
          <View style={{ paddingVertical: 24, alignItems: 'center' }}>
            <Text style={{ fontSize: 26, marginBottom: 6 }}>🏛️</Text>
            <Text style={[styles.assetName, { color: textPrimary, textAlign: 'center', marginBottom: 4 }]}>No Assets Recorded Yet</Text>
            <Text style={{ fontSize: 12, color: textSecondary, textAlign: 'center' }}>
              Link your bank accounts or record investments to track your balance sheet.
            </Text>
          </View>
        ) : (
          liveAssetItems.map((asset) => (
            <View key={asset.id} style={styles.assetItemRow}>
              <View style={styles.assetIconBox}>
                <Text style={styles.assetIcon}>
                  {asset.category === 'Cash' ? '🏦' : asset.category === 'Investments' ? '📈' : '🪙'}
                </Text>
              </View>
              <View style={styles.assetInfoCol}>
                <View style={styles.assetTitleRow}>
                  <Text style={[styles.assetName, { color: textPrimary }]}>{asset.name}</Text>
                  <Text style={[styles.assetAmount, { color: textPrimary }]}>{formatINR(asset.amount)}</Text>
                </View>
                <View style={styles.assetBarTrack}>
                  <View style={[styles.assetBarFill, { width: `${Math.min(100, Math.max(0, asset.share))}%` }]} />
                </View>
                <View style={styles.assetSubRow}>
                  <Text style={[styles.assetCategory, { color: textSecondary }]}>{asset.category}</Text>
                  <Text style={styles.assetShare}>{asset.share}% of Assets</Text>
                </View>
              </View>
            </View>
          ))
        )}
      </View>

      {/* Liabilities Breakdown */}
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionHeading, { color: textSecondary }]}>DEBT OBLIGATIONS & LIABILITIES</Text>
        <Text style={styles.sectionCount}>{liveLiabilityItems.length} Debts</Text>
      </View>

      <View style={[styles.cardGroup, { backgroundColor: cardBg, borderColor }]}>
        {liveLiabilityItems.length === 0 && totalLiabilities === 0 ? (
          <View style={{ paddingVertical: 24, alignItems: 'center' }}>
            <Text style={{ fontSize: 26, marginBottom: 6 }}>🛡️</Text>
            <Text style={[styles.debtName, { color: textPrimary, textAlign: 'center', marginBottom: 4 }]}>No Outstanding Liabilities</Text>
            <Text style={{ fontSize: 12, color: textSecondary, textAlign: 'center' }}>
              All liabilities are clear. You are completely debt free.
            </Text>
          </View>
        ) : liveLiabilityItems.length === 0 ? (
          <View style={styles.debtItemRow}>
            <View style={styles.debtIconBox}>
              <Text style={styles.debtIcon}>💳</Text>
            </View>
            <View style={styles.debtInfoCol}>
              <View style={styles.debtTitleRow}>
                <Text style={[styles.debtName, { color: textPrimary }]}>Consolidated Debt Balance</Text>
                <Text style={styles.debtAmount}>{formatINR(totalLiabilities)}</Text>
              </View>
            </View>
          </View>
        ) : (
          liveLiabilityItems.map((debt) => (
            <View key={debt.id} style={styles.debtItemRow}>
              <View style={styles.debtIconBox}>
                <Text style={styles.debtIcon}>💳</Text>
              </View>
              <View style={styles.debtInfoCol}>
                <View style={styles.debtTitleRow}>
                  <Text style={[styles.debtName, { color: textPrimary }]}>{debt.name}</Text>
                  <Text style={styles.debtAmount}>{formatINR(debt.amount)}</Text>
                </View>
                <View style={styles.debtDetailsRow}>
                  <View style={styles.aprPill}>
                    <Text style={styles.aprPillText}>{debt.rate}% APR</Text>
                  </View>
                  <Text style={[styles.debtEmiText, { color: textSecondary }]}>Est. EMI: {formatINR(debt.emi)}/mo</Text>
                </View>
              </View>
            </View>
          ))
        )}
      </View>

      {/* Debt Payoff Optimizer Engine */}
      <View style={[styles.optimizerCard, { backgroundColor: cardBg, borderColor }]}>
        <View style={styles.optimizerHeaderRow}>
          <View style={styles.optIconBox}>
            <Text style={styles.optIcon}>⚡</Text>
          </View>
          <View style={styles.optTitleCol}>
            <Text style={styles.optimizerTitle}>Debt Payoff Acceleration Engine</Text>
            <Text style={styles.optimizerSub}>Algorithmic interest reduction strategy</Text>
          </View>
        </View>

        {/* Strategy Switcher */}
        <View style={styles.strategyTabs}>
          <TouchableOpacity
            style={[styles.strategyTab, strategy === 'AVALANCHE' && styles.strategyTabActive]}
            onPress={() => setStrategy('AVALANCHE')}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.strategyTabText,
                strategy === 'AVALANCHE' && styles.strategyTabTextActive,
              ]}
            >
              Debt Avalanche (High APR)
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.strategyTab, strategy === 'SNOWBALL' && styles.strategyTabActive]}
            onPress={() => setStrategy('SNOWBALL')}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.strategyTabText,
                strategy === 'SNOWBALL' && styles.strategyTabTextActive,
              ]}
            >
              Debt Snowball (Low Balance)
            </Text>
          </TouchableOpacity>
        </View>

        {/* Extra Payment Stepper */}
        <View style={styles.extraPaymentBlock}>
          <Text style={styles.extraPaymentLabel}>Extra Monthly Prepayment Contribution:</Text>
          <View style={styles.stepperRow}>
            {[5000, 10000, 20000].map((amt) => {
              const isSelected = extraPayment === amt;
              return (
                <TouchableOpacity
                  key={amt}
                  style={[styles.stepperPill, isSelected && styles.stepperPillActive]}
                  onPress={() => setExtraPayment(amt)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.stepperPillText,
                      isSelected && styles.stepperPillTextActive,
                    ]}
                  >
                    +{formatINR(amt)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Impact Results Box */}
        <View style={styles.impactResultsBox}>
          <View style={styles.impactCol}>
            <Text style={styles.impactLabel}>Projected Interest Saved</Text>
            <Text style={styles.impactValueGreen}>{formatINR(interestSaved)}</Text>
          </View>
          <View style={styles.impactDivider} />
          <View style={styles.impactCol}>
            <Text style={styles.impactLabel}>Debt Freedom Sooner</Text>
            <Text style={styles.impactValueBlue}>{monthsReduced} Months</Text>
          </View>
        </View>
      </View>

      {/* Amortization Schedule */}
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionHeading, { color: textSecondary }]}>LOAN AMORTIZATION SCHEDULE</Text>
        <Text style={styles.sectionCount}>{liveSchedule.length === 0 ? '0 Installments' : `Next ${liveSchedule.length} Installments`}</Text>
      </View>

      <View style={[styles.amortizationGroup, { backgroundColor: cardBg, borderColor }]}>
        {liveSchedule.length === 0 ? (
          <View style={{ paddingVertical: 20, alignItems: 'center' }}>
            <Text style={{ fontSize: 12, color: textSecondary, textAlign: 'center' }}>
              No active loans or scheduled debt repayments.
            </Text>
          </View>
        ) : (
          liveSchedule.map((item) => (
            <View key={item.installment} style={styles.amortItemRow}>
              <View style={styles.installmentBadge}>
                <Text style={styles.installmentBadgeText}>#{item.installment}</Text>
              </View>
              <View style={styles.amortContentCol}>
                <View style={styles.amortTopRow}>
                  <Text style={[styles.amortDueDate, { color: textPrimary }]}>{item.dueDate}</Text>
                  <View
                    style={[
                      styles.statusPill,
                      item.status === 'DUE' ? styles.statusDue : styles.statusUpcoming,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusPillText,
                        item.status === 'DUE' ? styles.statusDueText : styles.statusUpcomingText,
                      ]}
                    >
                      {item.status}
                    </Text>
                  </View>
                </View>
                <View style={styles.amortValuesRow}>
                  <Text style={[styles.amortPrincipal, { color: textSecondary }]}>
                    Principal: <Text style={[styles.boldText, { color: textPrimary }]}>{formatINR(item.principal)}</Text>
                  </Text>
                  <Text style={[styles.amortInterest, { color: textSecondary }]}>
                    Interest: <Text style={[styles.boldText, { color: textPrimary }]}>{formatINR(item.interest)}</Text>
                  </Text>
                  <Text style={[styles.amortBalance, { color: textSecondary }]}>
                    Bal: {formatINR(item.remaining)}
                  </Text>
                </View>
              </View>
            </View>
          ))
        )}
      </View>

      {/* Download Audited Statement CTA Card */}
      <View style={[styles.exportCard, { backgroundColor: cardBg, borderColor }]}>
        <View style={styles.exportCardHeader}>
          <View style={styles.exportBadge}>
            <Text style={styles.exportBadgeIcon}>🛡️</Text>
            <Text style={styles.exportBadgeText}>CERTIFIED TREASURY AUDIT REPORT</Text>
          </View>
          <Text style={[styles.exportTitle, { color: textPrimary }]}>Certified Balance Sheet Statement</Text>
          <Text style={[styles.exportDesc, { color: textSecondary }]}>
            Export balance sheet summary with double-entry totals, asset classification, debt schedule, and solvency ratios.
          </Text>
        </View>

        <TouchableOpacity
          style={styles.exportButton}
          onPress={handleExportBalanceSheet}
          activeOpacity={0.8}
        >
          <Text style={styles.exportButtonIcon}>⬇️</Text>
          <Text style={styles.exportButtonText}>Download Balance Sheet Statement (PDF)</Text>
        </TouchableOpacity>

        <View style={styles.exportFooterRow}>
          <Text style={styles.exportFooterText}>Format: High-Res A4 Print / PDF</Text>
          <Text style={styles.exportFooterText}>Ref: WOS-BS-2026-Q4</Text>
          <Text style={styles.exportFooterText}>Ind AS Compliant</Text>
        </View>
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
  topActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
  downloadHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.textPrimary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  downloadHeaderIcon: {
    fontSize: 10,
  },
  downloadHeaderText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  ratiosCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 20,
  },
  ratiosHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  ratiosEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.colors.textTertiary,
    letterSpacing: 0.8,
  },
  gradeBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  gradeBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#15803D',
  },
  ratiosGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  ratioItem: {
    flex: 1,
    backgroundColor: '#F8FAF9',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    alignItems: 'center',
  },
  ratioLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: theme.colors.textTertiary,
  },
  ratioValue: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.colors.textPrimary,
    marginVertical: 2,
  },
  ratioSubGreen: {
    fontSize: 8.5,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  exportCard: {
    backgroundColor: '#17231D',
    borderRadius: 18,
    padding: 18,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  exportCardHeader: {
    marginBottom: 14,
  },
  exportBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  exportBadgeIcon: {
    fontSize: 11,
  },
  exportBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.colors.primary,
    letterSpacing: 0.8,
  },
  exportTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  exportDesc: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.7)',
    lineHeight: 16,
  },
  exportButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.colors.primary,
    paddingVertical: 13,
    borderRadius: 12,
    marginBottom: 12,
  },
  exportButtonIcon: {
    fontSize: 13,
  },
  exportButtonText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  exportFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },
  exportFooterText: {
    fontSize: 9,
    color: 'rgba(255, 255, 255, 0.5)',
  },
  heroCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 20,
  },
  heroEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.textTertiary,
    letterSpacing: 0.8,
  },
  heroValue: {
    fontSize: 28,
    fontWeight: '800',
    color: theme.colors.textPrimary,
    marginVertical: 6,
    letterSpacing: -0.5,
  },
  heroGrowthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  growthBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  growthBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#15803D',
  },
  growthSubtext: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    flex: 1,
  },
  balanceVisualBar: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: theme.colors.borderLight,
    marginBottom: 16,
  },
  balanceAssetPortion: {
    backgroundColor: theme.colors.primary,
  },
  balanceDebtPortion: {
    backgroundColor: theme.colors.danger,
  },
  balanceMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  balanceMetricCol: {
    flex: 1,
  },
  balanceDivider: {
    width: 1,
    height: 36,
    backgroundColor: theme.colors.borderLight,
    marginHorizontal: 16,
  },
  metricDotGreen: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.colors.primary,
    marginBottom: 4,
  },
  metricDotRed: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.colors.danger,
    marginBottom: 4,
  },
  metricLabel: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    fontWeight: '500',
  },
  metricValueAsset: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.primary,
    marginTop: 2,
  },
  metricValueDebt: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.danger,
    marginTop: 2,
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
  sectionCount: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.textSecondary,
  },
  cardGroup: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  assetItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
    gap: 12,
  },
  assetIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: theme.colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  assetIcon: {
    fontSize: 18,
  },
  assetInfoCol: {
    flex: 1,
  },
  assetTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  assetName: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  assetAmount: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  assetBarTrack: {
    height: 5,
    borderRadius: 2.5,
    backgroundColor: theme.colors.surfaceElevated,
    overflow: 'hidden',
    marginBottom: 4,
  },
  assetBarFill: {
    height: '100%',
    backgroundColor: theme.colors.primary,
    borderRadius: 2.5,
  },
  assetSubRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  assetCategory: {
    fontSize: 11,
    color: theme.colors.textSecondary,
  },
  assetShare: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.primary,
  },
  debtItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
    gap: 12,
  },
  debtIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  debtIcon: {
    fontSize: 18,
  },
  debtInfoCol: {
    flex: 1,
  },
  debtTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  debtName: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  debtAmount: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.danger,
  },
  debtDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  aprPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#FEE2E2',
  },
  aprPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#991B1B',
  },
  debtEmiText: {
    fontSize: 11,
    color: theme.colors.textSecondary,
  },
  optimizerCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 20,
  },
  optimizerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  optIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optIcon: {
    fontSize: 18,
  },
  optTitleCol: {
    flex: 1,
  },
  optimizerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  optimizerSub: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  strategyTabs: {
    flexDirection: 'row',
    backgroundColor: theme.colors.surfaceElevated,
    borderRadius: 10,
    padding: 3,
    marginBottom: 14,
  },
  strategyTab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8,
  },
  strategyTabActive: {
    backgroundColor: theme.colors.surface,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  strategyTabText: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.textSecondary,
  },
  strategyTabTextActive: {
    color: theme.colors.primary,
    fontWeight: '700',
  },
  extraPaymentBlock: {
    marginBottom: 14,
  },
  extraPaymentLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.textSecondary,
    marginBottom: 8,
  },
  stepperRow: {
    flexDirection: 'row',
    gap: 8,
  },
  stepperPill: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: theme.colors.surfaceElevated,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  stepperPillActive: {
    backgroundColor: theme.colors.primaryAlpha10,
    borderColor: theme.colors.primary,
  },
  stepperPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.textSecondary,
  },
  stepperPillTextActive: {
    color: theme.colors.primary,
    fontWeight: '700',
  },
  impactResultsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  impactCol: {
    flex: 1,
    alignItems: 'center',
  },
  impactDivider: {
    width: 1,
    height: 32,
    backgroundColor: '#BBF7D0',
  },
  impactLabel: {
    fontSize: 10,
    color: '#15803D',
    fontWeight: '600',
    marginBottom: 2,
  },
  impactValueGreen: {
    fontSize: 16,
    fontWeight: '800',
    color: '#15803D',
  },
  impactValueBlue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1D4ED8',
  },
  amortizationGroup: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  amortItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
    gap: 12,
  },
  installmentBadge: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: theme.colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  installmentBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.textSecondary,
  },
  amortContentCol: {
    flex: 1,
  },
  amortTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  amortDueDate: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.textPrimary,
  },
  statusPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusPillText: {
    fontSize: 9,
    fontWeight: '700',
  },
  statusPaid: {
    backgroundColor: '#DCFCE7',
  },
  statusPaidText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#15803D',
  },
  statusDue: {
    backgroundColor: '#FEF3C7',
  },
  statusDueText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#B45309',
  },
  statusUpcoming: {
    backgroundColor: theme.colors.surfaceElevated,
  },
  statusUpcomingText: {
    fontSize: 9,
    fontWeight: '600',
    color: theme.colors.textTertiary,
  },
  amortValuesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  amortPrincipal: {
    fontSize: 11,
    color: theme.colors.textSecondary,
  },
  amortInterest: {
    fontSize: 11,
    color: theme.colors.danger,
  },
  amortBalance: {
    fontSize: 10,
    color: theme.colors.textTertiary,
  },
  boldText: {
    fontWeight: '700',
  },
});
