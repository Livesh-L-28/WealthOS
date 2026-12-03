'use client';

import React from 'react';
import { Card, CardHeader } from '../ui/Card';
import {
  Repeat,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Clock,
} from 'lucide-react';

export interface ActivityEvent {
  id: string;
  type: 'SYNC' | 'OCR' | 'RECONCILIATION' | 'SIP' | 'ALERT';
  title: string;
  description: string;
  timestamp: string;
}

interface RecentActivityCardProps {
  activities?: ActivityEvent[];
}

export function RecentActivityCard({ activities = [] }: RecentActivityCardProps) {
  const getIcon = (type: ActivityEvent['type']) => {
    switch (type) {
      case 'ALERT':
        return AlertTriangle;
      case 'OCR':
        return FileText;
      case 'SIP':
        return Repeat;
      default:
        return CheckCircle2;
    }
  };

  return (
    <Card>
      <CardHeader
        title="Audit Trail & System Activity"
        subtitle="Immutable event logs from background OCR workers, bank feeds, and ledger verifications"
      />

      {activities.length === 0 ? (
        <div className="py-10 px-4 text-center rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC]">
          <p className="text-xs font-semibold text-[#0F172A]">No recent system activity</p>
          <p className="text-[11px] text-[#64748B] mt-1">
            Audit events will appear here as you post transactions, sync feeds, or upload statements.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {activities.map((act) => {
            const Icon = getIcon(act.type);

            return (
              <div key={act.id} className="flex items-start gap-3 p-3 rounded-xl hover:bg-[#F8FAFC] transition-colors">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 ${
                    act.type === 'ALERT'
                      ? 'bg-[#EF4444]/10 text-[#EF4444]'
                      : act.type === 'RECONCILIATION'
                      ? 'bg-[#10B981]/10 text-[#10B981]'
                      : 'bg-[#6475D8]/10 text-[#6475D8]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-[#0F172A]">{act.title}</h4>
                    <span className="text-[10px] text-[#475569] flex items-center gap-1 font-medium">
                      <Clock className="w-3 h-3 text-[#475569]" />
                      {act.timestamp}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#475569] mt-0.5 leading-relaxed">
                    {act.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
