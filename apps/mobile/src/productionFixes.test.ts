import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  accountingService,
  budgetService,
  investmentsService,
} from './api/domainServices';
import { apiClient } from './api/client';

describe('Production Audit & API Contract Regression Tests', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects WealthOSClient error envelopes ({ success: false }) cleanly across domain services', async () => {
    vi.spyOn(apiClient as any, 'request').mockResolvedValue({
      success: false,
      data: null,
      error: { code: 'UNAUTHORIZED', message: 'Expired token' },
    });

    const accounts = await accountingService.fetchAccounts();
    const txRes = await accountingService.postTransaction({
      title: 'Test',
      amount: 100,
      category: 'Groceries',
      type: 'DEBIT',
      accountId: '00000000-0000-4000-8000-000000000001',
      contraAccountId: '00000000-0000-4000-8000-000000000002',
    });
    const budgets = await budgetService.fetchBudgets();

    expect(accounts).toEqual([]);
    expect(txRes.success).toBe(false);
    expect(txRes.error).toContain('Expired token');
    expect(budgets).toEqual([]);
  });

  it('filters reversed journals and parses JournalEntryResponse summary fields without lines', async () => {
    vi.spyOn(apiClient as any, 'request').mockResolvedValue([
      {
        id: '11111111-1111-4111-8111-111111111111',
        entry_date: '2026-11-20',
        description: 'Monthly Salary Credit',
        source_type: 'INCOME',
        status: 'POSTED',
        total_debit: '125000.00',
        total_credit: '125000.00',
        reversal_of_entry_id: null,
        reversed_by_entry_id: null,
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        entry_date: '2026-11-19',
        description: 'Reversed Purchase',
        source_type: 'EXPENSE',
        status: 'REVERSED',
        total_debit: '500.00',
        total_credit: '500.00',
        reversal_of_entry_id: null,
        reversed_by_entry_id: '33333333-3333-4333-8333-333333333333',
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        entry_date: '2026-11-19',
        description: 'Counter Reversal Entry',
        source_type: 'REVERSAL',
        status: 'POSTED',
        total_debit: '500.00',
        total_credit: '500.00',
        reversal_of_entry_id: '22222222-2222-4222-8222-222222222222',
        reversed_by_entry_id: null,
      },
    ]);

    const txs = await accountingService.fetchTransactions();
    expect(txs).toHaveLength(1);
    expect(txs[0].title).toBe('Monthly Salary Credit');
    expect(txs[0].amount).toBe(125000);
    expect(txs[0].type).toBe('CREDIT');
  });

  it('sends valid BudgetCreate fields and maps total_amount + allocation spent_amount', async () => {
    const reqSpy = vi.spyOn(apiClient as any, 'request').mockImplementation(async (url: any, opts: any) => {
      if (opts?.method === 'POST' && url === '/api/v1/budgets') {
        const body = JSON.parse(opts.body);
        expect(body.start_date).toMatch(/^\d{4}-\d{2}-01$/);
        expect(body.end_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(body.total_amount).toBe('15000.00');
        return { id: '44444444-4444-4444-8444-444444444444', name: body.name, total_amount: '15000.00' };
      }
      if (String(url).startsWith('/api/v1/budgets')) {
        return [
          {
            id: '44444444-4444-4444-8444-444444444444',
            name: 'Groceries',
            total_amount: '15000.00',
            is_active: true,
            allocations: [{ spent_amount: '4200.50' }],
          },
        ];
      }
      return [];
    });

    const created = await budgetService.createBudget({
      category: 'Groceries',
      budgeted: 15000,
      color: '#10B981',
    });
    expect(created?.id).toBe('44444444-4444-4444-8444-444444444444');
    expect(created?.budgeted).toBe(15000);

    const list = await budgetService.fetchBudgets();
    expect(list).toHaveLength(1);
    expect(list[0].budgeted).toBe(15000);
    expect(list[0].spent).toBe(4200.5);
    expect(reqSpy).toHaveBeenCalled();
  });

  it('maps consolidated /api/v1/investments/portfolio holdings accurately', async () => {
    vi.spyOn(apiClient as any, 'request').mockResolvedValue({
      total_portfolio_value: '412000.00',
      holdings: [
        {
          instrument_id: '55555555-5555-4555-8555-555555555555',
          symbol: 'TCS',
          name: 'Tata Consultancy Services',
          instrument_type: 'EQUITY',
          total_quantity: '100',
          average_cost_price: '3500',
          current_price: '4120',
          total_cost_basis: '350000',
          current_market_value: '412000',
          unrealized_pnl: '62000',
          unrealized_pnl_percent: '17.71',
        },
      ],
    });

    const holdings = await investmentsService.fetchHoldings();
    expect(holdings).toHaveLength(1);
    expect(holdings[0].symbol).toBe('TCS');
    expect(holdings[0].currentValue).toBe(412000);
    expect(holdings[0].pnl).toBe(62000);
  });
});

