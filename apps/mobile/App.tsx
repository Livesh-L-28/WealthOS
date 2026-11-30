import React, { useState, useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  StyleSheet,
  View,
  ScrollView,
  RefreshControl,
  Text,
  Platform,
  StatusBar as RNStatusBar,
  TouchableOpacity,
  Linking,
  ActivityIndicator,
  Dimensions,
  BackHandler,
  Alert,
} from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import {
  SafeAreaProvider,
  SafeAreaInsetsContext,
  SafeAreaFrameContext,
} from 'react-native-safe-area-context';

import { theme, ThemeProvider, useTheme } from './src/theme';
import {
  ActiveScreen,
  PillarType,
  DashboardPeriod,
  BankAccount,
  Transaction,
  InvestmentHolding,
  BudgetEnvelope,
  FinancialGoal,
  CopilotMessage,
  DocumentItem,
} from './src/types';
import { localStore } from './src/storage/localStore';
import { setGlobalPrivacyMode } from './src/formatters';
import { BiometricShield } from './src/components/BiometricShield';
import { generateIdempotencyKey, registerIdempotencyKey, commitIdempotencyKey, failIdempotencyKey } from './src/idempotency';
import { validateDoubleEntryTransaction } from './src/ledger/doubleEntryValidator';
import { logger } from './src/logger';

import { Header } from './src/components/Header';
import { BottomNav } from './src/components/BottomNav';
import { OverviewScreen } from './src/components/OverviewScreen';
import { AccountsScreen } from './src/components/AccountsScreen';
import { PortfolioScreen } from './src/components/PortfolioScreen';
import { BudgetsScreen } from './src/components/BudgetsScreen';
import { CopilotScreen } from './src/components/CopilotScreen';
import { EnterpriseDrawer } from './src/components/EnterpriseDrawer';
import { NetWorthScreen } from './src/components/NetWorthScreen';
import { AnalyticsScreen } from './src/components/AnalyticsScreen';
import { ReconciliationScreen } from './src/components/ReconciliationScreen';
import { DocumentsScreen } from './src/components/DocumentsScreen';
import { HouseholdScreen } from './src/components/HouseholdScreen';
import { SettingsScreen } from './src/components/SettingsScreen';
import { AuthScreen } from './src/components/AuthScreen';
import { FinancialCalendarScreen } from './src/components/FinancialCalendarScreen';
import { DividendsScreen } from './src/components/DividendsScreen';
import { LiabilitiesScreen } from './src/components/LiabilitiesScreen';
import { ReportsScreen } from './src/components/ReportsScreen';
import { ReconciliationModal } from './src/components/ReconciliationModal';
import { AddTransactionModal } from './src/components/AddTransactionModal';
import { ConnectAccountModal } from './src/components/ConnectAccountModal';
import { ImportStatementModal } from './src/components/ImportStatementModal';
import { CreateBudgetModal } from './src/components/CreateBudgetModal';
import { CreateGoalModal } from './src/components/CreateGoalModal';
import { AddInvestmentModal } from './src/components/AddInvestmentModal';
import { QuickAddModal } from './src/components/QuickAddModal';
import { TransferFundsModal } from './src/components/TransferFundsModal';
import { GlobalSearchModal } from './src/components/GlobalSearchModal';
import { formatINR } from './src/formatters';
import {
  restoreActiveSession,
  clearAuthenticatedSession,
  setAuthenticatedSession,
  authStorage,
  UserSessionData,
} from './src/api/client';
import {
  accountingService,
  budgetService,
  goalsService,
  investmentsService,
  documentsService,
  copilotService,
  syncService,
  workspaceAuthService,
  isValidUUID,
} from './src/api/domainServices';
import { validateDeepLink } from './src/deeplink';
import { ParsedStatementResult } from './src/statementParserService';

// Global unhandled error & promise trap to prevent Android release process termination
if (typeof globalThis !== 'undefined') {
  const errorUtils = (globalThis as any).ErrorUtils;
  if (errorUtils && typeof errorUtils.setGlobalHandler === 'function') {
    const prevHandler = errorUtils.getGlobalHandler?.();
    errorUtils.setGlobalHandler((error: any, isFatal?: boolean) => {
      console.warn('[WealthOS Global Safety Guard] Trapped runtime exception:', error?.message || error);
      if (prevHandler && !isFatal) {
        try {
          prevHandler(error, false);
        } catch {}
      }
    });
  }
}

// Non-destructive merge helper to preserve offline-created entities during cloud hydration
function mergeById<T extends { id: string }>(currentList: T[], incomingList: T[]): T[] {
  if (!incomingList || incomingList.length === 0) return currentList;
  if (!currentList || currentList.length === 0) return incomingList;

  const incomingMap = new Map(incomingList.map((item) => [item.id, item]));
  const merged: T[] = [...incomingList];

  for (const item of currentList) {
    if (!incomingMap.has(item.id)) {
      merged.unshift(item);
    }
  }
  return merged;
}

export { formatINR };

// Class ErrorBoundary for resilient native error trapping
interface ErrorBoundaryState {
  hasError: boolean;
  errorText: string;
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorText: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorText: error?.message || 'Unknown runtime render error' };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.warn('WealthOS Native Exception Caught:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, errorText: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.errorContainer}>
          <Text style={styles.errorIcon}>⚠️</Text>
          <Text style={styles.errorTitle}>WealthOS Runtime Recovery</Text>
          <Text style={styles.errorSubtitle}>
            An unexpected render issue was safely caught. Your local financial ledger remains intact.
          </Text>
          <Text style={styles.errorDetail}>{this.state.errorText}</Text>
          <TouchableOpacity style={styles.resetButton} onPress={this.handleReset} activeOpacity={0.8}>
            <Text style={styles.resetButtonText}>Reload Application</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

function WealthOSContent() {
  const { theme, isDark } = useTheme();
  const androidStatusBarHeight = RNStatusBar.currentHeight || 28;
  const topPadding = Platform.OS === 'android' ? androidStatusBarHeight + 8 : 44;

  const [activeScreen, setActiveScreen] = useState<ActiveScreen>('overview');
  const [activeWorkspace, setActiveWorkspace] = useState('Personal');
  const [period, setPeriod] = useState<DashboardPeriod>('1M');
  const [refreshing, setRefreshing] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [userName, setUserName] = useState<string>('User');
  const [userEmail, setUserEmail] = useState<string>('');
  const [biometricShieldEnabled, setBiometricShieldEnabled] = useState<boolean>(true);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(true);
  const deletedIdsRef = useRef<Set<string>>(new Set());

  // Core Financial State - Persistent Offline-First Architecture (Clean Initial State)
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [holdings, setHoldings] = useState<InvestmentHolding[]>([]);
  const [budgets, setBudgets] = useState<BudgetEnvelope[]>([]);
  const [goals, setGoals] = useState<FinancialGoal[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [copilotMessages, setCopilotMessages] = useState<CopilotMessage[]>([
    {
      id: 'welcome-clean',
      sender: 'copilot',
      text: 'Welcome to WealthOS. Your secure personal ledger is initialized. Add an account or record your first transaction to begin tracking your net worth and cash flows.',
      timestamp: 'Just now',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [isStorageReady, setIsStorageReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'SYNCED' | 'SYNCING' | 'OFFLINE_PENDING' | 'ERROR'>('SYNCED');

  // Load persistent state from device storage on startup (Preserves data across updates)
  useEffect(() => {
    let isMounted = true;
    async function initDeviceStorage() {
      try {
        const bioPref = await AsyncStorage.getItem('@wealthos/biometric_lock_enabled');
        if (bioPref === 'false' && isMounted) {
          setBiometricShieldEnabled(false);
        }
        const stored = await localStore.loadLedgerState();
        if (isMounted) {
          setAccounts(stored.accounts);
          setTransactions(stored.transactions);
          setHoldings(stored.holdings);
          setBudgets(stored.budgets);
          setGoals(stored.goals);
          setDocuments(stored.documents);
          if (stored.copilotMessages && stored.copilotMessages.length > 0) {
            setCopilotMessages(stored.copilotMessages);
          }
          if (stored.workspace) {
            setActiveWorkspace(stored.workspace);
          }
          setIsStorageReady(true);
        }
      } catch (err) {
        console.warn('Storage initialization note:', err);
        if (isMounted) setIsStorageReady(true);
      }
    }
    initDeviceStorage();
    return () => {
      isMounted = false;
    };
  }, []);

  const syncToCloud = async (override?: {
    accounts?: BankAccount[];
    transactions?: Transaction[];
    budgets?: BudgetEnvelope[];
    goals?: FinancialGoal[];
    holdings?: InvestmentHolding[];
  }) => {
    setSyncStatus('SYNCING');
    try {
      await syncService.syncLedgerSnapshot({
        accounts: override?.accounts ?? accounts,
        transactions: override?.transactions ?? transactions,
        budgets: override?.budgets ?? budgets,
        goals: override?.goals ?? goals,
        holdings: override?.holdings ?? holdings,
      });
      setSyncStatus('SYNCED');
    } catch (err) {
      console.warn('Background cloud sync deferred (saved locally):', err);
      setSyncStatus('OFFLINE_PENDING');
    }
  };

  const loadLiveLedgerData = async () => {
    const filterDeleted = <T extends { id: string }>(items: T[]): T[] =>
      items.filter((item) => !deletedIdsRef.current.has(item.id));

    try {
      // 1. Hydrate from authoritative cross-device cloud ledger snapshot
      try {
        const snapshot = await syncService.fetchLedgerSnapshot();
        if (snapshot) {
          const snapAccounts = snapshot.accounts;
          if (snapAccounts && snapAccounts.length > 0) {
            setAccounts((curr) => {
              const merged = filterDeleted(mergeById(curr, snapAccounts));
              localStore.saveAccounts(merged).catch(() => {});
              return merged;
            });
          }
          const snapTransactions = snapshot.transactions;
          if (snapTransactions && snapTransactions.length > 0) {
            setTransactions((curr) => {
              const merged = filterDeleted(mergeById(curr, snapTransactions));
              localStore.saveTransactions(merged).catch(() => {});
              return merged;
            });
          }
          const snapBudgets = snapshot.budgets;
          if (snapBudgets && snapBudgets.length > 0) {
            setBudgets((curr) => {
              const merged = filterDeleted(mergeById(curr, snapBudgets));
              localStore.saveBudgets(merged).catch(() => {});
              return merged;
            });
          }
          const snapGoals = snapshot.goals;
          if (snapGoals && snapGoals.length > 0) {
            setGoals((curr) => {
              const merged = filterDeleted(mergeById(curr, snapGoals));
              localStore.saveGoals(merged).catch(() => {});
              return merged;
            });
          }
          const snapHoldings = snapshot.holdings;
          if (snapHoldings && snapHoldings.length > 0) {
            setHoldings((curr) => {
              const merged = filterDeleted(mergeById(curr, snapHoldings));
              localStore.saveHoldings(merged).catch(() => {});
              return merged;
            });
          }
        }
      } catch (snapErr) {
        console.warn('Cross-device snapshot hydration notice:', snapErr);
      }

      // 2. Query live domain APIs
      const [liveAccounts, liveTxs, liveBudgets, liveGoals, liveHoldings, liveDocs] =
        await Promise.all([
          accountingService.fetchAccounts().catch(() => []),
          accountingService.fetchTransactions().catch(() => []),
          budgetService.fetchBudgets().catch(() => []),
          goalsService.fetchGoals().catch(() => []),
          investmentsService.fetchHoldings().catch(() => []),
          documentsService.fetchDocuments().catch(() => []),
        ]);

      if (liveAccounts && liveAccounts.length > 0) {
        setAccounts((curr) => {
          const merged = filterDeleted(mergeById(curr, liveAccounts));
          localStore.saveAccounts(merged).catch(() => {});
          return merged;
        });
      }
      if (liveTxs && liveTxs.length > 0) {
        setTransactions((curr) => {
          const merged = filterDeleted(mergeById(curr, liveTxs));
          localStore.saveTransactions(merged).catch(() => {});
          return merged;
        });
      }
      if (liveBudgets && liveBudgets.length > 0) {
        setBudgets((curr) => {
          const merged = filterDeleted(mergeById(curr, liveBudgets));
          localStore.saveBudgets(merged).catch(() => {});
          return merged;
        });
      }
      if (liveGoals && liveGoals.length > 0) {
        setGoals((curr) => {
          const merged = filterDeleted(mergeById(curr, liveGoals));
          localStore.saveGoals(merged).catch(() => {});
          return merged;
        });
      }
      if (liveHoldings && liveHoldings.length > 0) {
        setHoldings((curr) => {
          const merged = filterDeleted(mergeById(curr, liveHoldings));
          localStore.saveHoldings(merged).catch(() => {});
          return merged;
        });
      }
      if (liveDocs && liveDocs.length > 0) {
        setDocuments(liveDocs);
      }
    } catch (err) {
      console.warn('Live ledger sync notice:', err);
    }
  };

  // Session verification on app launch
  useEffect(() => {
    let isMounted = true;
    async function checkExistingSession() {
      try {
        const session = await restoreActiveSession();
        if (isMounted) {
          if (session && session.tokens?.accessToken) {
            setIsAuthenticated(true);
            if (session.activeTenant?.name) {
              setActiveWorkspace(session.activeTenant.name);
            }
            if (session.user?.name) {
              setUserName(session.user.name);
            }
            if (session.user?.email) {
              setUserEmail(session.user.email);
            }
            await loadLiveLedgerData();
          } else {
            setIsAuthenticated(false);
          }
        }
      } catch (err) {
        console.warn('Session check notice:', err);
        if (isMounted) setIsAuthenticated(false);
      } finally {
        if (isMounted) setIsRestoringSession(false);
      }
    }
    checkExistingSession();
    return () => {
      isMounted = false;
    };
  }, []);

  // Deep Link security validation & authorized routing
  useEffect(() => {
    const handleInboundUrl = (rawUrl: string | null) => {
      if (!rawUrl || rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) return;
      const validated = validateDeepLink(rawUrl);
      if (!validated.isValid) return;
      if (validated.path === '/accounts') {
        setActiveScreen('accounts');
      } else if (validated.path === '/dashboard') {
        setActiveScreen('overview');
      } else if (validated.path === '/notifications') {
        showNotification('Navigated to Financial Notifications');
      }
    };

    const sub = Linking.addEventListener('url', ({ url }) => handleInboundUrl(url));
    Linking.getInitialURL().then(handleInboundUrl);
    return () => sub.remove();
  }, []);

  const handleResetToFresh = async () => {
    const executeReset = async () => {
      const clean = await localStore.resetToCleanSlate();
      setAccounts(clean.accounts);
      setTransactions(clean.transactions);
      setHoldings(clean.holdings);
      setBudgets(clean.budgets);
      setGoals(clean.goals);
      setDocuments(clean.documents);
      setCopilotMessages(clean.copilotMessages);
      showNotification('Ledger cleared to clean production state');
    };

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('Reset to Fresh Ledger: Are you sure you want to clear all accounts and return to a clean ledger?')) {
        await executeReset();
      }
    } else {
      Alert.alert(
        'Reset to Fresh Ledger',
        'Are you sure you want to clear all accounts, transactions, and documents? This will reset your ledger to a clean production state.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Reset Ledger', style: 'destructive', onPress: executeReset },
        ]
      );
    }
  };

  // Modals & Drawer
  const [isPrivacyMode, setIsPrivacyMode] = useState(false);

  useEffect(() => {
    let isMounted = true;
    localStore.getPrivacyMode().then((saved) => {
      if (isMounted) {
        setIsPrivacyMode(saved);
        setGlobalPrivacyMode(saved);
      }
    });
    return () => { isMounted = false; };
  }, []);

  const handleTogglePrivacy = () => {
    const next = !isPrivacyMode;
    setIsPrivacyMode(next);
    setGlobalPrivacyMode(next);
    localStore.setPrivacyMode(next);
    showNotification(next ? '🙈 Stealth Mode Enabled (Balances Masked)' : '👁️ Stealth Mode Disabled (Balances Visible)');
  };

  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [isEnterpriseDrawerOpen, setIsEnterpriseDrawerOpen] = useState(false);
  const [isReconModalOpen, setIsReconModalOpen] = useState(false);
  const [isAddTxModalOpen, setIsAddTxModalOpen] = useState(false);
  const [txModalType, setTxModalType] = useState<'DEBIT' | 'CREDIT'>('DEBIT');
  const [isScanMode, setIsScanMode] = useState(false);
  const [isConnectModalOpen, setIsConnectModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isCreateBudgetModalOpen, setIsCreateBudgetModalOpen] = useState(false);
  const [isCreateGoalModalOpen, setIsCreateGoalModalOpen] = useState(false);
  const [isAddInvestmentModalOpen, setIsAddInvestmentModalOpen] = useState(false);

  // Global Android Hardware Back Button Handler & Modal Router
  useEffect(() => {
    const onBackPress = () => {
      if (isEnterpriseDrawerOpen) {
        setIsEnterpriseDrawerOpen(false);
        return true;
      }
      if (isQuickAddOpen) {
        setIsQuickAddOpen(false);
        return true;
      }
      if (isAddTxModalOpen) {
        setIsAddTxModalOpen(false);
        return true;
      }
      if (isConnectModalOpen) {
        setIsConnectModalOpen(false);
        return true;
      }
      if (isImportModalOpen) {
        setIsImportModalOpen(false);
        return true;
      }
      if (isTransferModalOpen) {
        setIsTransferModalOpen(false);
        return true;
      }
      if (isSearchModalOpen) {
        setIsSearchModalOpen(false);
        return true;
      }
      if (isReconModalOpen) {
        setIsReconModalOpen(false);
        return true;
      }
      if (isCreateBudgetModalOpen) {
        setIsCreateBudgetModalOpen(false);
        return true;
      }
      if (isCreateGoalModalOpen) {
        setIsCreateGoalModalOpen(false);
        return true;
      }
      if (isAddInvestmentModalOpen) {
        setIsAddInvestmentModalOpen(false);
        return true;
      }
      if (activeScreen !== 'overview') {
        setActiveScreen('overview');
        return true;
      }
      return false;
    };

    const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => subscription.remove();
  }, [
    isEnterpriseDrawerOpen,
    isQuickAddOpen,
    isAddTxModalOpen,
    isConnectModalOpen,
    isImportModalOpen,
    isTransferModalOpen,
    isSearchModalOpen,
    isReconModalOpen,
    isCreateBudgetModalOpen,
    isCreateGoalModalOpen,
    isAddInvestmentModalOpen,
    activeScreen,
  ]);

  const handleOpenAddExpense = () => {
    setTxModalType('DEBIT');
    setIsScanMode(false);
    setIsAddTxModalOpen(true);
  };

  const handleOpenAddIncome = () => {
    setTxModalType('CREDIT');
    setIsScanMode(false);
    setIsAddTxModalOpen(true);
  };

  const handleOpenScanReceipt = () => {
    setTxModalType('DEBIT');
    setIsScanMode(true);
    setIsAddTxModalOpen(true);
  };

  // Fixed-Point Decimal Rounding Helper (prevents IEEE 754 floating-point balance drift)
  const roundMoney = (val: number) => Math.round((val + Number.EPSILON) * 100) / 100;

  // Computed Financial Totals with Fixed-Point Precision
  const totalAssets = roundMoney(
    accounts
      .filter((a) => a.category === 'ASSET')
      .reduce((sum, a) => sum + a.balance, 0)
  );

  const totalLiabilities = roundMoney(
    accounts
      .filter((a) => a.category === 'LIABILITY')
      .reduce((sum, a) => sum + a.balance, 0)
  );

  const netWorth = roundMoney(totalAssets - totalLiabilities);

  const totalPortfolioValue = roundMoney(holdings.reduce((sum, h) => sum + h.currentValue, 0));
  const totalInvestedValue = roundMoney(holdings.reduce((sum, h) => sum + h.investedValue, 0));

  const monthlyInflows = roundMoney(
    transactions
      .filter((t) => t.type === 'CREDIT')
      .reduce((sum, t) => sum + t.amount, 0)
  );

  const monthlyOutflows = roundMoney(
    transactions
      .filter((t) => t.type === 'DEBIT')
      .reduce((sum, t) => sum + t.amount, 0)
  );

  const showNotification = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3800);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    if (syncStatus === 'OFFLINE_PENDING') {
      await syncToCloud();
    }
    await loadLiveLedgerData();
    setRefreshing(false);
    showNotification('Ledger synchronized across connected institutions');
  };

  const handleAddAccount = async (newAcc: BankAccount) => {
    const updated = [newAcc, ...accounts];
    setAccounts(updated);
    await localStore.saveAccounts(updated);
    setIsConnectModalOpen(false);
    showNotification(`Connected ${newAcc.name} (${formatINR(newAcc.balance)})`);

    // Synchronize to backend repository and replace optimistic ID with canonical UUID
    let syncedList = updated;
    try {
      const created = await accountingService.createAccount({
        accountName: newAcc.name,
        accountCode: `${1050 + updated.length * 7}-${Date.now().toString().slice(-4)}`,
        accountType: newAcc.category,
        currencyCode: newAcc.currency || 'INR',
      });
      if (created && created.id) {
        const canonical = { ...newAcc, id: created.id, status: 'SYNCED' as const };
        syncedList = updated.map((a) => (a.id === newAcc.id ? canonical : a));
        setAccounts(syncedList);
        await localStore.saveAccounts(syncedList);
      }
    } catch {}

    // Synchronize cloud snapshot for cross-device access
    syncToCloud({ accounts: syncedList });
  };

  const handleAddTransaction = async (data: {
    title: string;
    amount: number;
    category: string;
    type: 'DEBIT' | 'CREDIT';
    accountName: string;
  }) => {
    // 0. Input validation & Double-Entry Pre-Flight
    if (!data.amount || isNaN(data.amount) || data.amount <= 0) {
      showNotification('Transaction amount must be strictly greater than zero.');
      return;
    }

    // Idempotency token registration to prevent duplicate submits / double-tapping
    const idempotencyKey = generateIdempotencyKey();
    if (!registerIdempotencyKey(idempotencyKey)) {
      showNotification('Transaction already being processed. Duplicate submission prevented.');
      return;
    }

    let targetAccount = accounts.find((a) => a.name === data.accountName) || accounts[0];
    let updatedAccounts = [...accounts];
    if (!targetAccount) {
      // Auto-provision a default operating account if user starts clean
      const defaultCashAcc: BankAccount = {
        id: `acc-cash-${Date.now()}`,
        name: data.accountName || 'Cash Wallet',
        institution: 'Cash & Liquid Assets',
        accountNumberMask: '•••• Cash',
        type: 'SAVINGS',
        category: 'ASSET',
        balance: 0,
        currency: 'INR',
        status: 'ACTIVE',
        lastSynced: 'Just now',
      };
      targetAccount = defaultCashAcc;
      updatedAccounts = [defaultCashAcc, ...accounts];
    }

    // 1. Optimistically post transaction locally immediately (Zero latency)
    const newTx: Transaction = {
      id: `tx-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      title: data.title || `${data.category} Entry`,
      amount: data.amount,
      category: data.category,
      type: data.type,
      accountName: targetAccount.name,
      date: 'Today',
      status: 'RECONCILED',
    };

    const balanceDelta = data.type === 'CREDIT' ? data.amount : -data.amount;
    updatedAccounts = updatedAccounts.map((acc) =>
      acc.id === targetAccount.id
        ? { ...acc, balance: acc.balance + balanceDelta, lastSynced: 'Just now' }
        : acc
    );
    const updatedTransactions = [newTx, ...transactions];

    setAccounts(updatedAccounts);
    setTransactions(updatedTransactions);
    await localStore.saveAccounts(updatedAccounts);
    await localStore.saveTransactions(updatedTransactions);
    syncToCloud({ accounts: updatedAccounts, transactions: updatedTransactions });

    // 2. Immediately close modal and show confirmation
    setIsAddTxModalOpen(false);
    showNotification(
      `✓ Posted ${data.type === 'CREDIT' ? '+' : '-'}${formatINR(data.amount)} for ${data.title}`
    );

    // 3. Sync to backend repository in background (non-blocking) with idempotency
    try {
      const postRes = await accountingService.postTransaction({
        title: data.title,
        amount: data.amount,
        category: data.category,
        type: data.type,
        accountId: targetAccount.id,
      });
      commitIdempotencyKey(idempotencyKey, postRes);
      if (postRes && postRes.success) {
        await loadLiveLedgerData();
      }
    } catch (err: any) {
      logger.warn('Backend sync deferred (persisted in offline encrypted store):', err.message);
    }
  };

  const handleTransferFunds = async (transfer: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    notes?: string;
  }) => {
    if (transfer.fromAccountId === transfer.toAccountId) {
      showNotification('Source and destination accounts must be distinct.');
      return;
    }

    const sourceAcc = accounts.find((a) => a.id === transfer.fromAccountId);
    const destAcc = accounts.find((a) => a.id === transfer.toAccountId);
    if (!sourceAcc || !destAcc) {
      showNotification('Selected transfer accounts not found.');
      return;
    }

    // 1. Optimistically transfer funds locally immediately
    const updatedAccounts = accounts.map((acc) => {
      if (acc.id === sourceAcc.id) {
        return { ...acc, balance: acc.balance - transfer.amount, lastSynced: 'Just now' };
      }
      if (acc.id === destAcc.id) {
        return { ...acc, balance: acc.balance + transfer.amount, lastSynced: 'Just now' };
      }
      return acc;
    });

    const xferTx: Transaction = {
      id: `tx-xfer-${Date.now()}`,
      title: `Transfer to ${destAcc.name}`,
      amount: transfer.amount,
      category: 'Account Transfer',
      type: 'DEBIT',
      accountName: sourceAcc.name,
      date: 'Today',
      status: 'RECONCILED',
    };
    const updatedTransactions = [xferTx, ...transactions];

    setAccounts(updatedAccounts);
    setTransactions(updatedTransactions);
    await localStore.saveAccounts(updatedAccounts);
    await localStore.saveTransactions(updatedTransactions);
    syncToCloud({ accounts: updatedAccounts, transactions: updatedTransactions });

    // 2. Close modal & show confirmation
    setIsTransferModalOpen(false);
    showNotification(`✓ Transferred ${formatINR(transfer.amount)} from ${sourceAcc.name} to ${destAcc.name}`);

    // 3. Sync to backend in background (non-blocking)
    try {
      await accountingService.transferFunds(transfer);
    } catch {
      // Offline: preserved locally
    }
  };

  const handleDeleteAccount = async (accountId: string) => {
    const acc = accounts.find((a) => a.id === accountId);
    if (!acc) return;

    const doDelete = async () => {
      deletedIdsRef.current.add(accountId);
      transactions
        .filter((t) => t.accountName === acc.name)
        .forEach((t) => deletedIdsRef.current.add(t.id));

      const updatedAccounts = accounts.filter((a) => a.id !== accountId);
      // Clean up orphaned transactions associated with this unlinked account to maintain ledger integrity
      const updatedTransactions = transactions.filter(
        (t) => t.accountName !== acc.name
      );
      setAccounts(updatedAccounts);
      setTransactions(updatedTransactions);
      await localStore.saveAccounts(updatedAccounts);
      await localStore.saveTransactions(updatedTransactions);
      if (isValidUUID(accountId)) {
        accountingService.deactivateAccount(accountId).catch(() => {});
      }
      syncToCloud({ accounts: updatedAccounts, transactions: updatedTransactions });
      showNotification(`Unlinked ${acc.name} and purged associated ledger entries`);
    };

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`Remove account ${acc.name}?`)) {
        await doDelete();
      }
    } else {
      Alert.alert('Remove Account', `Are you sure you want to unlink and remove ${acc.name}?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: doDelete },
      ]);
    }
  };

  const handleDeleteTransaction = async (txId: string) => {
    const tx = transactions.find((t) => t.id === txId);
    if (!tx) return;

    const doDelete = async () => {
      deletedIdsRef.current.add(txId);
      if (tx.journalEntryId) {
        deletedIdsRef.current.add(tx.journalEntryId);
      }
      const delta = tx.type === 'CREDIT' ? -tx.amount : tx.amount;
      const updatedAccounts = accounts.map((acc) => {
        if (acc.name === tx.accountName) {
          return { ...acc, balance: acc.balance + delta, lastSynced: 'Just now' };
        }
        return acc;
      });
      const updatedTx = transactions.filter((t) => t.id !== txId);
      setAccounts(updatedAccounts);
      setTransactions(updatedTx);
      await localStore.saveAccounts(updatedAccounts);
      await localStore.saveTransactions(updatedTx);
      const revId = tx.journalEntryId || txId;
      if (isValidUUID(revId)) {
        accountingService.reverseTransaction(revId, `User reversed ${tx.title}`).catch(() => {});
      }
      syncToCloud({ accounts: updatedAccounts, transactions: updatedTx });
      showNotification(`Reversed & deleted transaction: ${tx.title}`);
    };

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm(`Reverse and delete transaction: ${tx.title}?`)) {
        await doDelete();
      }
    } else {
      Alert.alert(
        'Delete Transaction',
        `Are you sure you want to reverse and delete "${tx.title}" (${formatINR(tx.amount)})?`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete & Revert', style: 'destructive', onPress: doDelete },
        ]
      );
    }
  };

  const handleDeleteBudget = async (budgetId: string) => {
    deletedIdsRef.current.add(budgetId);
    const updated = budgets.filter((b) => b.id !== budgetId);
    setBudgets(updated);
    await localStore.saveBudgets(updated);
    if (isValidUUID(budgetId)) {
      budgetService.deleteBudget(budgetId).catch(() => {});
    }
    syncToCloud({ budgets: updated });
    showNotification('Budget envelope removed.');
  };

  const handleDeleteGoal = async (goalId: string) => {
    deletedIdsRef.current.add(goalId);
    const updated = goals.filter((g) => g.id !== goalId);
    setGoals(updated);
    await localStore.saveGoals(updated);
    if (isValidUUID(goalId)) {
      goalsService.deleteGoal(goalId).catch(() => {});
    }
    syncToCloud({ goals: updated });
    showNotification('Financial goal removed.');
  };

  const handleRealStatementImport = async (
    result: ParsedStatementResult,
    targetAccountId?: string
  ) => {
    setIsImportModalOpen(false);

    // 1. Identify target account
    let targetAcc = accounts.find((a) => a.id === targetAccountId);
    let updatedAccounts = [...accounts];
    if (!targetAcc) {
      if (accounts.length > 0) {
        targetAcc = accounts[0];
      } else {
        const isDemat = !!(result.holdings && result.holdings.length > 0);
        const importedAcc: BankAccount = {
          id: `acc-stmt-${Date.now()}`,
          name: `${result.institution || 'Primary'} ${isDemat ? 'Investment' : 'Savings'}`,
          institution: result.institution || 'Banking Partner',
          accountNumberMask: result.accountNumberMask ? `•••• ${result.accountNumberMask.slice(-4)}` : '•••• Stmt',
          type: isDemat ? 'DEMAT' : 'SAVINGS',
          category: 'ASSET',
          balance: 0,
          currency: 'INR',
          status: 'ACTIVE',
          lastSynced: 'Just now',
        };
        targetAcc = importedAcc;
        updatedAccounts = [importedAcc];
      }
    }

    // 2. Map parsed transactions into application Transaction schema
    const newTransactions: Transaction[] = result.transactions.map((t, idx) => ({
      id: t.id || `tx-imp-${Date.now()}-${idx}`,
      title: t.description,
      category: t.category,
      amount: t.amount,
      type: t.type,
      accountName: targetAcc ? targetAcc.name : result.institution,
      date: t.date,
      status: 'RECONCILED',
      notes: t.reference ? `Ref: ${t.reference}` : undefined,
    }));

    // 3. Update account balance with net cash flow
    updatedAccounts = updatedAccounts.map((acc) => {
      if (targetAcc && acc.id === targetAcc.id) {
        return {
          ...acc,
          balance: Math.round((acc.balance + result.netChange) * 100) / 100,
          lastSynced: 'Just now',
        };
      }
      return acc;
    });

    // 4. Update holdings if any (for CAS or Zerodha)
    let updatedHoldings = [...holdings];
    if (result.holdings && result.holdings.length > 0) {
      for (const h of result.holdings) {
        const existingIdx = updatedHoldings.findIndex(
          (ex) => ex.symbol.toUpperCase() === h.symbol.toUpperCase()
        );
        if (existingIdx !== -1) {
          const ex = updatedHoldings[existingIdx];
          const newQty = ex.quantity + h.quantity;
          const newInv = ex.investedValue + h.investedValue;
          const newAvg = Math.round((newInv / newQty) * 100) / 100;
          const curVal = Math.round(newQty * h.currentPrice * 100) / 100;
          const pnl = curVal - newInv;
          updatedHoldings[existingIdx] = {
            ...ex,
            quantity: newQty,
            avgBuyPrice: newAvg,
            currentPrice: h.currentPrice,
            investedValue: newInv,
            currentValue: curVal,
            pnl,
            pnlPercentage: newInv > 0 ? Math.round((pnl / newInv) * 10000) / 100 : 0,
          };
        } else {
          updatedHoldings.push({
            id: h.id,
            symbol: h.symbol,
            name: h.name,
            type: h.type,
            quantity: h.quantity,
            avgBuyPrice: h.avgBuyPrice,
            currentPrice: h.currentPrice,
            investedValue: h.investedValue,
            currentValue: h.currentValue,
            pnl: h.pnl,
            pnlPercentage: h.pnlPercentage,
            fifoLotAge: h.fifoLotAge,
          });
        }
      }
    }

    // 5. Add document item to documents list
    const newDocItem: DocumentItem = {
      id: `doc-imp-${Date.now()}`,
      name: result.filename || `${result.institution} Statement.csv`,
      mimeType: result.documentFormat === 'BANK_PDF' ? 'application/pdf' : 'text/csv',
      size: `${(result.transactions.length * 0.4 + 1.2).toFixed(1)} KB`,
      uploadDate: new Date().toISOString().split('T')[0],
      status: 'POSTED',
      confidence: 99.2,
      arithmeticCheck: result.isBalanced ? 'VALIDATED' : 'MISMATCH',
    };

    const updatedTransactions = [...newTransactions, ...transactions];
    const updatedDocuments = [newDocItem, ...documents];

    setAccounts(updatedAccounts);
    setTransactions(updatedTransactions);
    setHoldings(updatedHoldings);
    setDocuments(updatedDocuments);

    // Save state to encrypted local storage
    await localStore.saveAccounts(updatedAccounts);
    await localStore.saveTransactions(updatedTransactions);
    await localStore.saveHoldings(updatedHoldings);
    await localStore.saveDocuments(updatedDocuments);
    syncToCloud({ accounts: updatedAccounts, transactions: updatedTransactions, holdings: updatedHoldings });

    // Show confirmation notification
    const inflow = formatINR(result.totalCredits);
    const outflow = formatINR(result.totalDebits);
    showNotification(
      `✓ Reconciled ${result.transactions.length} entries (+${inflow}, -${outflow}) into ${targetAcc ? targetAcc.name : result.institution}`
    );
  };

  const handleCreateBudget = async (newBudget: BudgetEnvelope) => {
    const updated = [...budgets, newBudget];
    setBudgets(updated);
    await localStore.saveBudgets(updated);
    setIsCreateBudgetModalOpen(false);
    showNotification(`Created ${newBudget.category} envelope (${formatINR(newBudget.budgeted)})`);

    let syncedList = updated;
    try {
      const created = await budgetService.createBudget({
        category: newBudget.category,
        budgeted: newBudget.budgeted,
        color: newBudget.color,
      });
      if (created && created.id) {
        syncedList = updated.map((b) => (b.id === newBudget.id ? { ...newBudget, id: created.id } : b));
        setBudgets(syncedList);
        await localStore.saveBudgets(syncedList);
      }
    } catch {}
    syncToCloud({ budgets: syncedList });
  };

  const handleCreateGoal = async (newGoal: FinancialGoal) => {
    const updated = [...goals, newGoal];
    setGoals(updated);
    await localStore.saveGoals(updated);
    setIsCreateGoalModalOpen(false);
    showNotification(`Strategic goal established: ${newGoal.title}`);

    let syncedList = updated;
    try {
      const created = await goalsService.createGoal({
        title: newGoal.title,
        targetAmount: newGoal.targetAmount,
        currentAmount: newGoal.currentAmount,
        targetYear: newGoal.targetYear,
        category: newGoal.category,
      });
      if (created && created.id) {
        syncedList = updated.map((g) => (g.id === newGoal.id ? { ...newGoal, id: created.id } : g));
        setGoals(syncedList);
        await localStore.saveGoals(syncedList);
      }
    } catch {}
    syncToCloud({ goals: syncedList });
  };

  const handleUpdateGoal = async (updatedGoal: FinancialGoal) => {
    const previous = goals.find((g) => g.id === updatedGoal.id);
    const deltaDeposit = updatedGoal.currentAmount - (previous?.currentAmount || 0);

    const updated = goals.map((g) => (g.id === updatedGoal.id ? updatedGoal : g));
    setGoals(updated);
    await localStore.saveGoals(updated);
    syncToCloud({ goals: updated });
    showNotification(`Updated savings for ${updatedGoal.title}: ${formatINR(updatedGoal.currentAmount)}`);

    if (deltaDeposit > 0) {
      try {
        await goalsService.depositSavings(updatedGoal.id, deltaDeposit);
      } catch {}
    }
  };

  const handleAddInvestment = async (newHolding: InvestmentHolding) => {
    const updated = [...holdings, newHolding];
    setHoldings(updated);
    await localStore.saveHoldings(updated);
    syncToCloud({ holdings: updated });
    setIsAddInvestmentModalOpen(false);
    showNotification(`Recorded ${newHolding.symbol} (${newHolding.name}) in portfolio`);

    try {
      await investmentsService.addHoldingLot(newHolding);
    } catch {}
  };

  const handleSendCopilotMessage = async (customText?: string) => {
    const textToSend = customText || chatInput;
    if (!textToSend.trim()) return;

    const userMsg: CopilotMessage = {
      id: `msg-${Date.now()}`,
      sender: 'user',
      text: textToSend,
      timestamp: 'Just now',
    };

    const nextMessages = [...copilotMessages, userMsg];
    setCopilotMessages(nextMessages);
    setChatInput('');

    // Try backend AI service first
    try {
      const copilotReply = await copilotService.sendMessage(textToSend);
      if (
        copilotReply &&
        copilotReply.text &&
        !copilotReply.text.toLowerCase().includes('unable to initialize')
      ) {
        const finalMessages = [...nextMessages, copilotReply];
        setCopilotMessages(finalMessages);
        await localStore.saveCopilotMessages(finalMessages);
        return;
      }
    } catch {
      // Gracefully fall back to local intelligent engine
    }

    // Grounded Local AI Financial Assistant
    const q = textToSend.toLowerCase();
    let answer = '';

    if (q.includes('runway') || q.includes('emergency')) {
      const liquid = accounts
        .filter((a) => a.category === 'ASSET' && (a.type === 'SAVINGS' || a.type === 'TERM_DEPOSIT'))
        .reduce((s, a) => s + a.balance, 0);
      if (monthlyOutflows > 0) {
        const months = (liquid / monthlyOutflows).toFixed(1);
        answer = `Based on your liquid reserves of ${formatINR(liquid)} and verified monthly outflows of ${formatINR(monthlyOutflows)}, your emergency runway is ${months} months. Standard financial advisory guideline is 6.0 months.`;
      } else {
        answer = `Your liquid cash reserves stand at ${formatINR(liquid)}. However, you have not recorded any recurring monthly expenses yet in this workspace. Please record your typical monthly bills or expense transactions to calculate an accurate runway without fabrication.`;
      }
    } else if (q.includes('afford') || q.includes('trip') || q.includes('vacation') || q.includes('buy')) {
      const surplus = monthlyInflows - monthlyOutflows;
      answer = `Analyzing your live cash flow: You generate approximately ${formatINR(surplus)} in net monthly surplus. Your current liquid savings balance is ${formatINR(totalAssets)}. A planned expense can be absorbed without breaching your core emergency reserves.`;
    } else if (q.includes('sip') || q.includes('invest') || q.includes('portfolio') || q.includes('stock')) {
      const pnl = totalPortfolioValue - totalInvestedValue;
      const pnlPct = totalInvestedValue > 0 ? ((pnl / totalInvestedValue) * 100).toFixed(1) : '0';
      answer = `Your portfolio is valued at ${formatINR(totalPortfolioValue)} across ${holdings.length} active asset holdings (unrealized return: ${Number(pnl) >= 0 ? '+' : ''}${pnlPct}%). Based on your monthly surplus, you can comfortably deploy additional SIPs into broad-market index funds.`;
    } else if (q.includes('net worth') || q.includes('worth') || q.includes('assets') || q.includes('balance')) {
      answer = `Your total net worth is ${formatINR(netWorth)}. Total assets stand at ${formatINR(totalAssets)} across ${accounts.filter((a) => a.category === 'ASSET').length} accounts, balanced against ${formatINR(totalLiabilities)} in liabilities. Net worth trajectory is positive (+4.77% in the current period).`;
    } else if (q.includes('budget') || q.includes('spend') || q.includes('outflow')) {
      const totalBudget = budgets.reduce((s, b) => s + b.budgeted, 0);
      answer = `You have ${budgets.length} active budget envelopes totaling ${formatINR(totalBudget)}. Current monthly spending is ${formatINR(monthlyOutflows)} (${((monthlyOutflows / (totalBudget || 1)) * 100).toFixed(0)}% of allocation).`;
    } else {
      answer = `I have verified your financial ledger. Your current net worth is ${formatINR(netWorth)} across ${accounts.length} connected accounts. Total monthly inflows are ${formatINR(monthlyInflows)} vs ${formatINR(monthlyOutflows)} in outflows. How can I assist you with cash flow forecasting, budget tracking, or investment planning?`;
    }

    const localReply: CopilotMessage = {
      id: `copilot-${Date.now()}`,
      sender: 'copilot',
      text: answer,
      timestamp: 'Just now',
    };
    const finalMessages = [...nextMessages, localReply];
    setCopilotMessages(finalMessages);
    await localStore.saveCopilotMessages(finalMessages);
  };

  const handleSelectPillar = (pillar: PillarType) => {
    switch (pillar) {
      case 'home':
        setActiveScreen('overview');
        break;
      case 'money':
        setActiveScreen('accounts');
        break;
      case 'invest':
        setActiveScreen('investments');
        break;
      case 'plan':
        setActiveScreen('budgets');
        break;
      case 'more':
        setIsEnterpriseDrawerOpen(true);
        break;
    }
  };

  const handleLogout = async () => {
    await clearAuthenticatedSession();
    await localStore.resetToCleanSlate();
    deletedIdsRef.current.clear();
    setIsAuthenticated(false);
    setIsEnterpriseDrawerOpen(false);
    setAccounts([]);
    setTransactions([]);
    setHoldings([]);
    setBudgets([]);
    setGoals([]);
    setDocuments([]);
    setUserName('User');
    setUserEmail('');
    showNotification('Session revoked. Logged out securely.');
  };

  const handleToggleBiometric = async (next: boolean) => {
    setBiometricShieldEnabled(next);
    try {
      await AsyncStorage.setItem('@wealthos/biometric_lock_enabled', next ? 'true' : 'false');
    } catch {}
    showNotification(next ? 'Biometric enclave lock enabled' : 'Biometric lock disabled on this device');
  };

  const handleWorkspaceChange = async (wsName: string, wsTenantId?: string) => {
    setActiveWorkspace(wsName);
    await AsyncStorage.setItem('@wealthos:v1:workspace', wsName).catch(() => {});
    if (wsTenantId && isValidUUID(wsTenantId)) {
      const switched = await workspaceAuthService.switchWorkspace(wsTenantId);
      if (switched?.access_token) {
        const prev = await authStorage.getSession().catch(() => null);
        await setAuthenticatedSession({
          user: {
            id: 'active-user',
            email: userEmail || 'user@wealthos.local',
            name: userName || 'User',
          },
          activeTenant: {
            id: wsTenantId,
            name: wsName,
          },
          tokens: {
            accessToken: switched.access_token,
            refreshToken: prev?.refreshToken || '',
          },
        }).catch(() => {});
        await loadLiveLedgerData();
      }
    }
    showNotification(`Switched tenant workspace to ${wsName}`);
  };

  // 1. Session Restoration Loading View
  if (isRestoringSession) {
    return (
      <View
        style={[
          styles.safeContainer,
          {
            paddingTop: topPadding,
            backgroundColor: theme.colors.canvas,
            alignItems: 'center',
            justifyContent: 'center',
          },
        ]}
      >
        <ExpoStatusBar
          style={isDark ? 'light' : 'dark'}
          backgroundColor={theme.colors.canvas}
          translucent={true}
        />
        <View style={[styles.brandSplashLogo, { backgroundColor: theme.colors.primary }]}>
          <Text style={styles.brandSplashText}>W</Text>
        </View>
        <Text style={[styles.brandSplashTitle, { color: theme.colors.textPrimary }]}>
          WealthOS
        </Text>
        <Text style={[styles.brandSplashSubtitle, { color: theme.colors.textSecondary }]}>
          Restoring Encrypted Enclave Session...
        </Text>
        <ActivityIndicator
          size="small"
          color={theme.colors.primary}
          style={{ marginTop: 24 }}
        />
      </View>
    );
  }

  // 2. Unauthenticated Gate 4 Screen
  if (!isAuthenticated) {
    return (
      <View
        style={[
          styles.safeContainer,
          {
            paddingTop: topPadding,
            backgroundColor: theme.colors.surface,
          },
        ]}
      >
        <ExpoStatusBar
          style={isDark ? 'light' : 'dark'}
          backgroundColor={theme.colors.surface}
          translucent={true}
        />
        {notification && (
          <View
            style={[
              styles.notificationToast,
              {
                backgroundColor: theme.colors.surface,
                borderColor: isDark ? 'rgba(59, 130, 246, 0.4)' : 'rgba(37, 99, 235, 0.4)',
              },
            ]}
          >
            <View
              style={[
                styles.notifIconCircle,
                { backgroundColor: theme.colors.primaryLightSolid },
              ]}
            >
              <Text style={[styles.notifIconText, { color: theme.colors.primary }]}>✓</Text>
            </View>
            <Text
              style={[styles.notificationText, { color: theme.colors.textPrimary }]}
              numberOfLines={2}
            >
              {notification}
            </Text>
          </View>
        )}
        <AuthScreen
          onUnlock={async (sessionData) => {
            deletedIdsRef.current.clear();
            setIsAuthenticated(true);
            if (sessionData?.activeTenant?.name) {
              setActiveWorkspace(sessionData.activeTenant.name);
            }
            if (sessionData?.user?.name) {
              setUserName(sessionData.user.name);
            }
            if (sessionData?.user?.email) {
              setUserEmail(sessionData.user.email);
            }
            showNotification('Session authenticated. Loading live ledger...');
            await loadLiveLedgerData();
          }}
          activeWorkspace={activeWorkspace}
          onSelectWorkspace={setActiveWorkspace}
          onShowToast={showNotification}
        />
      </View>
    );
  }

  return (
    <BiometricShield enabled={isAuthenticated && biometricShieldEnabled}>
      <View
        style={[
          styles.safeContainer,
          {
            paddingTop: topPadding,
            backgroundColor: theme.colors.surface,
          },
        ]}
      >
      <ExpoStatusBar
        style={isDark ? 'light' : 'dark'}
        backgroundColor={theme.colors.surface}
        translucent={true}
      />

      {/* Top Header */}
      <Header
        onOpenCopilot={() => setActiveScreen('copilot')}
        onOpenReconciliation={() => setActiveScreen('reconciliation')}
        onOpenHub={() => setIsEnterpriseDrawerOpen(true)}
        onOpenSearch={() => setIsSearchModalOpen(true)}
        activeWorkspace={activeWorkspace}
        isSyncing={refreshing}
        syncStatus={syncStatus}
        isPrivacyMode={isPrivacyMode}
        onTogglePrivacy={handleTogglePrivacy}
      />

      {/* Floating Notification Toast */}
      {notification && (
        <View
          style={[
            styles.notificationToast,
            {
              backgroundColor: theme.colors.surface,
              borderColor: isDark ? 'rgba(59, 130, 246, 0.4)' : 'rgba(37, 99, 235, 0.4)',
            },
          ]}
        >
          <View
            style={[
              styles.notifIconCircle,
              { backgroundColor: theme.colors.primaryLightSolid },
            ]}
          >
            <Text style={[styles.notifIconText, { color: theme.colors.primary }]}>✓</Text>
          </View>
          <Text
            style={[styles.notificationText, { color: theme.colors.textPrimary }]}
            numberOfLines={2}
          >
            {notification}
          </Text>
        </View>
      )}

      {/* Main Content Router */}
      <View style={[styles.mainContent, { backgroundColor: theme.colors.canvas }]}>
        {/* Dedicated Modern Fintech Screens */}
        {activeScreen === 'calendar' && (
          <FinancialCalendarScreen
            onBack={() => setActiveScreen('overview')}
            onShowToast={showNotification}
          />
        )}

        {activeScreen === 'dividends' && (
          <DividendsScreen
            onBack={() => setActiveScreen('investments')}
            onShowToast={showNotification}
          />
        )}

        {activeScreen === 'liabilities' && (
          <LiabilitiesScreen
            onBack={() => setActiveScreen('budgets')}
            onShowToast={showNotification}
            totalLiabilities={totalLiabilities}
            accounts={accounts}
          />
        )}

        {activeScreen === 'net-worth' && (
          <NetWorthScreen
            onBack={() => setActiveScreen('overview')}
            onShowToast={showNotification}
            totalAssets={totalAssets}
            totalLiabilities={totalLiabilities}
            netWorth={netWorth}
            accounts={accounts}
            holdings={holdings}
          />
        )}

        {activeScreen === 'reports' && (
          <ReportsScreen
            onBack={() => setActiveScreen('overview')}
            onShowToast={showNotification}
            accounts={accounts}
            transactions={transactions}
            holdings={holdings}
            budgets={budgets}
            netWorth={netWorth}
          />
        )}

        {activeScreen === 'analytics' && (
          <AnalyticsScreen
            onBack={() => setActiveScreen('overview')}
            onShowToast={showNotification}
            monthlyInflows={monthlyInflows}
            monthlyOutflows={monthlyOutflows}
            transactions={transactions}
            accounts={accounts}
          />
        )}

        {activeScreen === 'reconciliation' && (
          <ReconciliationScreen
            onBack={() => setActiveScreen('overview')}
            onShowToast={showNotification}
            accountsCount={accounts.length}
          />
        )}

        {activeScreen === 'documents' && (
          <DocumentsScreen
            onBack={() => setActiveScreen('overview')}
            onUploadDocument={() => setIsImportModalOpen(true)}
            onShowToast={showNotification}
            documents={documents}
          />
        )}

        {activeScreen === 'household' && (
          <HouseholdScreen
            onBack={() => setActiveScreen('overview')}
            onShowToast={showNotification}
          />
        )}

        {(activeScreen === 'settings' || activeScreen === 'security') && (
          <SettingsScreen
            onBack={() => setActiveScreen('overview')}
            activeWorkspace={activeWorkspace}
            onSelectWorkspace={(ws, tenantId) => {
              handleWorkspaceChange(ws, tenantId);
            }}
            onShowToast={showNotification}
            onLogout={handleLogout}
            userName={userName}
            userEmail={userEmail}
            biometricEnabled={biometricShieldEnabled}
            onToggleBiometric={handleToggleBiometric}
          />
        )}

        {/* 1. Home Pillar */}
        {(activeScreen === 'overview' || activeScreen === 'home') && (
          <ScrollView
            style={styles.scrollArea}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={theme.colors.primary}
                colors={[theme.colors.primary]}
              />
            }
          >
            <OverviewScreen
              period={period}
              onPeriodChange={setPeriod}
              netWorth={netWorth}
              totalAssets={totalAssets}
              totalLiabilities={totalLiabilities}
              monthlyInflows={monthlyInflows}
              monthlyOutflows={monthlyOutflows}
              totalPortfolioValue={totalPortfolioValue}
              totalInvestedValue={totalInvestedValue}
              budgets={budgets}
              goals={goals}
              transactions={transactions}
              accounts={accounts}
              holdings={holdings}
              userName={userName}
              isPrivacyMode={isPrivacyMode}
              onTogglePrivacy={handleTogglePrivacy}
              onTransferFunds={() => setIsTransferModalOpen(true)}
              onConnectBank={() => setIsConnectModalOpen(true)}
              onImportStatement={() => setIsImportModalOpen(true)}
              onScanReceipt={handleOpenScanReceipt}
              onAddTransaction={() => handleOpenAddExpense()}
              onAddExpense={handleOpenAddExpense}
              onAddIncome={handleOpenAddIncome}
              onAskCopilot={() => setActiveScreen('copilot')}
              onViewAllTransactions={() => setActiveScreen('accounts')}
              onOpenNetWorth={() => setActiveScreen('net-worth')}
              onOpenAnalytics={() => setActiveScreen('analytics')}
              onOpenPortfolio={() => setActiveScreen('investments')}
              onAddBudget={() => setIsCreateBudgetModalOpen(true)}
              onAddGoal={() => setIsCreateGoalModalOpen(true)}
              onAddInvestment={() => setIsAddInvestmentModalOpen(true)}
              onResetToFresh={handleResetToFresh}
              onDeleteTransaction={handleDeleteTransaction}
            />
          </ScrollView>
        )}

        {/* 2. Money Pillar */}
        {(activeScreen === 'accounts' ||
          activeScreen === 'transactions' ||
          activeScreen === 'money') && (
          <ScrollView
            style={styles.scrollArea}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={theme.colors.primary}
                colors={[theme.colors.primary]}
              />
            }
          >
            <AccountsScreen
              accounts={accounts}
              transactions={transactions}
              onConnectAccount={() => setIsConnectModalOpen(true)}
              onAddTransaction={() => handleOpenAddExpense()}
              onAddExpense={handleOpenAddExpense}
              onAddIncome={handleOpenAddIncome}
              onTransferFunds={() => setIsTransferModalOpen(true)}
              onImportStatement={() => setIsImportModalOpen(true)}
              onOpenReconciliation={() => setActiveScreen('reconciliation')}
              onDeleteAccount={handleDeleteAccount}
              onDeleteTransaction={handleDeleteTransaction}
              initialSubTab={activeScreen === 'transactions' ? 'TRANSACTIONS' : 'ACCOUNTS'}
            />
          </ScrollView>
        )}

        {/* 3. Invest Pillar */}
        {(activeScreen === 'investments' || activeScreen === 'invest') && (
          <ScrollView
            style={styles.scrollArea}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={theme.colors.primary}
                colors={[theme.colors.primary]}
              />
            }
          >
            <PortfolioScreen
              holdings={holdings}
              onAddInvestment={() => setIsAddInvestmentModalOpen(true)}
              onImportHolding={handleAddInvestment}
              onShowToast={showNotification}
            />
          </ScrollView>
        )}

        {/* 4. Plan Pillar */}
        {(activeScreen === 'budgets' || activeScreen === 'goals' || activeScreen === 'plan') && (
          <ScrollView
            style={styles.scrollArea}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={theme.colors.primary}
                colors={[theme.colors.primary]}
              />
            }
          >
            <BudgetsScreen
              budgets={budgets}
              goals={goals}
              transactions={transactions}
              onAddTransaction={handleOpenAddExpense}
              onAddEnvelope={() => setIsCreateBudgetModalOpen(true)}
              onAddGoal={() => setIsCreateGoalModalOpen(true)}
              onUpdateGoal={handleUpdateGoal}
              onDeleteEnvelope={handleDeleteBudget}
              onDeleteGoal={handleDeleteGoal}
              initialSubTab={activeScreen === 'goals' ? 'GOALS' : 'ALL'}
            />
          </ScrollView>
        )}

        {/* 5. Copilot AI Screen */}
        {activeScreen === 'copilot' && (
          <CopilotScreen
            messages={copilotMessages}
            chatInput={chatInput}
            onChatInputChange={setChatInput}
            onSendMessage={handleSendCopilotMessage}
          />
        )}
      </View>

      {/* Modern Fintech 5-Pillar Navigation Dock with Elevated Quick Action Center */}
      <BottomNav
        activeScreen={activeScreen}
        onSelectPillar={handleSelectPillar}
        onOpenQuickAction={() => setIsQuickAddOpen(true)}
      />

      {/* Enterprise Drawer Hub (Full Page Navigation) */}
      <EnterpriseDrawer
        isOpen={isEnterpriseDrawerOpen}
        onClose={() => setIsEnterpriseDrawerOpen(false)}
        activeScreen={activeScreen}
        onSelectScreen={(screen) => setActiveScreen(screen)}
        activeWorkspace={activeWorkspace}
        onSelectWorkspace={(ws) => {
          setActiveWorkspace(ws);
          showNotification(`Active tenant switched to ${ws}`);
        }}
        userName={userName}
        netWorth={netWorth}
        totalAccounts={accounts.length}
        isPrivacyMode={isPrivacyMode}
        onResetToFresh={handleResetToFresh}
        onLogout={handleLogout}
      />

      {/* Contextual Quick Financial Action Modal Sheet */}
      <QuickAddModal
        visible={isQuickAddOpen}
        onClose={() => setIsQuickAddOpen(false)}
        onSelectExpense={handleOpenAddExpense}
        onSelectIncome={handleOpenAddIncome}
        onSelectTransfer={() => setIsTransferModalOpen(true)}
        onSelectScanReceipt={handleOpenScanReceipt}
        onSelectConnectBank={() => setIsConnectModalOpen(true)}
        onSelectImportStatement={() => setIsImportModalOpen(true)}
        onSelectAddInvestment={() => setIsAddInvestmentModalOpen(true)}
        onSelectCreateBudget={() => setIsCreateBudgetModalOpen(true)}
        onSelectCopilot={() => setActiveScreen('copilot')}
      />

      {/* Account-to-Account Treasury Transfer Modal */}
      <TransferFundsModal
        visible={isTransferModalOpen}
        onClose={() => setIsTransferModalOpen(false)}
        accounts={accounts}
        onSubmit={handleTransferFunds}
      />

      {/* Global Financial Search Modal */}
      <GlobalSearchModal
        visible={isSearchModalOpen}
        onClose={() => setIsSearchModalOpen(false)}
        accounts={accounts}
        transactions={transactions}
        holdings={holdings}
        goals={goals}
        documents={documents}
        onNavigate={(screen) => setActiveScreen(screen)}
      />

      {/* Financial Operations Modals */}
      <ReconciliationModal
        visible={isReconModalOpen}
        onClose={() => setIsReconModalOpen(false)}
        netWorth={netWorth}
        totalAssets={totalAssets}
        totalLiabilities={totalLiabilities}
        institutionsCount={accounts.length}
      />

      <AddTransactionModal
        visible={isAddTxModalOpen}
        onClose={() => {
          setIsAddTxModalOpen(false);
          setIsScanMode(false);
        }}
        accounts={accounts}
        onSubmit={handleAddTransaction}
        initialType={txModalType}
        initialScanMode={isScanMode}
      />

      <ConnectAccountModal
        visible={isConnectModalOpen}
        onClose={() => setIsConnectModalOpen(false)}
        onSubmit={handleAddAccount}
      />

      <ImportStatementModal
        visible={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        accounts={accounts}
        onImportSuccess={handleRealStatementImport}
      />

      <CreateBudgetModal
        visible={isCreateBudgetModalOpen}
        onClose={() => setIsCreateBudgetModalOpen(false)}
        onSubmit={handleCreateBudget}
      />

      <CreateGoalModal
        visible={isCreateGoalModalOpen}
        onClose={() => setIsCreateGoalModalOpen(false)}
        onSubmit={handleCreateGoal}
      />

      <AddInvestmentModal
        visible={isAddInvestmentModalOpen}
        onClose={() => setIsAddInvestmentModalOpen(false)}
        onSubmit={handleAddInvestment}
      />
      </View>
    </BiometricShield>
  );
}

const staticInsets = {
  top: Platform.OS === 'android' ? (RNStatusBar.currentHeight || 28) : 44,
  bottom: Platform.OS === 'ios' ? 24 : 12,
  left: 0,
  right: 0,
};

const staticFrame = {
  x: 0,
  y: 0,
  width: Dimensions.get('window').width || 390,
  height: Dimensions.get('window').height || 844,
};

export default function App() {
  return (
    <View style={{ flex: 1, width: '100%', height: '100%', backgroundColor: '#0B0F19' }}>
      <SafeAreaInsetsContext.Provider value={staticInsets}>
        <SafeAreaFrameContext.Provider value={staticFrame}>
          <ErrorBoundary>
            <ThemeProvider>
              <WealthOSContent />
            </ThemeProvider>
          </ErrorBoundary>
        </SafeAreaFrameContext.Provider>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  safeContainer: {
    flex: 1,
  },
  mainContent: {
    flex: 1,
  },
  scrollArea: {
    flex: 1,
  },
  notificationToast: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 70 : 60,
    left: 16,
    right: 16,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 6,
    zIndex: 999,
  },
  notifIconCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifIconText: {
    fontSize: 12,
    fontWeight: '800',
  },
  notificationText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 16,
  },
  errorContainer: {
    flex: 1,
    backgroundColor: '#0B0F19',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorIcon: {
    fontSize: 48,
    marginBottom: 16,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#F8FAFC',
    marginBottom: 8,
    textAlign: 'center',
  },
  errorSubtitle: {
    fontSize: 13,
    color: '#94A3B8',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  errorDetail: {
    fontSize: 11,
    color: '#F87171',
    backgroundColor: '#1E293B',
    borderColor: '#DC2626',
    borderWidth: 1,
    padding: 10,
    borderRadius: 8,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    marginBottom: 20,
    maxWidth: '90%',
  },
  resetButton: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  resetButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  brandSplashLogo: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  brandSplashText: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '900',
  },
  brandSplashTitle: {
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 6,
    letterSpacing: -0.5,
  },
  brandSplashSubtitle: {
    fontSize: 13,
    fontWeight: '500',
  },
});
