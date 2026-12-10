import React from 'react';
import {
  CheckCircle2,
  Clock,
  XCircle,
  Loader2,
  MessageSquare,
  MessageSquareDot,
} from 'lucide-react';
import { AccountStatus, OrderStatus, TicketStatus } from '../types/database';

export const OrderStatusLabel: React.FC<{ status: OrderStatus | string }> = ({ status }) => {
  switch (status) {
    case 'Paid':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Paid</span>
        </span>
      );
    case 'Completed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Completed</span>
        </span>
      );
    case 'Processing':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700">
          <Loader2 className="w-3.5 h-3.5 shrink-0" />
          <span>Processing</span>
        </span>
      );
    case 'Cancelled':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Cancelled</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>{status || 'Pending'}</span>
        </span>
      );
  }
};

export const AccountStatusLabel: React.FC<{ status: AccountStatus | string }> = ({ status }) => {
  switch (status) {
    case 'approved':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Approved</span>
        </span>
      );
    case 'rejected':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          <span>Rejected</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>Pending</span>
        </span>
      );
  }
};

export const TicketStatusLabel: React.FC<{ status: TicketStatus | string }> = ({ status }) => {
  if (status === 'Answered') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
        <MessageSquare className="w-3.5 h-3.5 shrink-0" />
        <span>Answered</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
      <MessageSquareDot className="w-3.5 h-3.5 shrink-0" />
      <span>Open</span>
    </span>
  );
};
