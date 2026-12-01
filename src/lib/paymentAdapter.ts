import { PaymentGatewayId } from '../types';

export interface PaymentGatewayOption {
  id: PaymentGatewayId;
  label: string;
  regionNote: string;
  mode: 'sandbox';
  processingNote: string;
}

export const PAYMENT_GATEWAYS: PaymentGatewayOption[] = [
  {
    id: 'jazzcash',
    label: 'JazzCash Mobile Wallet',
    regionNote: 'Pakistan · PKR',
    mode: 'sandbox',
    processingNote: 'Sandbox adapter — live JazzCash Merchant API credentials required for production settlement.',
  },
  {
    id: 'easypaisa',
    label: 'Easypaisa Wallet',
    regionNote: 'Pakistan · PKR',
    mode: 'sandbox',
    processingNote: 'Sandbox adapter — live Easypaisa Open API credentials required for production settlement.',
  },
  {
    id: 'bank_transfer',
    label: 'RAAST / IBFT Bank Transfer',
    regionNote: 'All Pakistani Banks · PKR',
    mode: 'sandbox',
    processingNote: 'Sandbox adapter — verifies manual/IBFT reference in development.',
  },
  {
    id: 'card',
    label: 'Local Debit / Credit Card (1Link)',
    regionNote: 'Pakistan · PKR',
    mode: 'sandbox',
    processingNote: 'Sandbox adapter — PayFast / Safepay tokenization ready.',
  },
  {
    id: 'international_card',
    label: 'International Card (Overseas Remittance)',
    regionNote: 'UK / US / UAE / EU · Converted to PKR',
    mode: 'sandbox',
    processingNote: 'Sandbox adapter — Stripe / Wise international settlement ready for overseas families.',
  },
];

export const PLATFORM_FEE_RATE = 0.05; // 5% platform fee

export function calculateFeeBreakdown(agreedAmountPkr: number): {
  grossAmountPkr: number;
  platformFeePkr: number;
  netPayoutPkr: number;
} {
  const gross = Math.max(0, Math.round(agreedAmountPkr));
  const fee = Math.max(10, Math.round(gross * PLATFORM_FEE_RATE));
  return {
    grossAmountPkr: gross,
    platformFeePkr: fee,
    netPayoutPkr: Math.max(0, gross - fee),
  };
}

export function generateSandboxReference(gateway: PaymentGatewayId): string {
  const prefixMap: Record<PaymentGatewayId, string> = {
    jazzcash: 'SBX-JC',
    easypaisa: 'SBX-EP',
    bank_transfer: 'SBX-RA',
    card: 'SBX-CD',
    international_card: 'SBX-INT',
  };
  const rand = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `${prefixMap[gateway]}-${rand}`;
}
