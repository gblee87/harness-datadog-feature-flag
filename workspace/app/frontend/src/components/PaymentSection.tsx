import { useState } from 'react';
import { trackAction, trackError } from '../datadog';
import type { PaymentResponse } from '../types';

interface PaymentSectionProps {
  useV2: boolean;
}

interface PaymentResult {
  success: boolean;
  data?: PaymentResponse;
  error?: string;
}

export default function PaymentSection({ useV2 }: PaymentSectionProps) {
  const [amount, setAmount] = useState<string>('99.99');
  const [loading, setLoading] = useState<boolean>(false);
  const [result, setResult] = useState<PaymentResult | null>(null);

  const handlePayment = async () => {
    setLoading(true);
    setResult(null);

    const numAmount = parseFloat(amount);

    if (isNaN(numAmount) || numAmount <= 0) {
      setResult({ success: false, error: 'Invalid amount' });
      setLoading(false);
      return;
    }

    try {
      const response = await fetch('/api/v1/payment/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: localStorage.getItem('ff_demo_user_id') ?? 'user-001',
          amount: numAmount,
          useV2,
        }),
      });

      if (!response.ok) {
        throw new Error(`Payment failed with status ${response.status}`);
      }

      const data = (await response.json()) as PaymentResponse;

      trackAction('payment_success', {
        processor: data.processor,
        amount: numAmount,
        useV2,
      });

      setResult({ success: true, data });
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Payment failed');
      trackError(error, {
        amount: numAmount,
        useV2,
      });
      trackAction('payment_error', {
        amount: numAmount,
        useV2,
        error: error.message,
      });
      setResult({ success: false, error: error.message });
    } finally {
      setLoading(false);
    }
  };

  if (useV2) {
    return (
      <div className="card">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-100">
            <svg className="h-5 w-5 text-primary-600" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z" />
            </svg>
          </div>
          <div>
            <h3 className="font-semibold text-gray-900">Payment V2 - Modern Processor</h3>
            <p className="text-xs text-primary-600 font-medium">New payment engine active</p>
          </div>
          <span className="badge-green ml-auto">V2 Active</span>
        </div>

        <div className="space-y-4">
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="card-number" className="block text-xs font-medium text-gray-500 mb-1">
                  Card Number
                </label>
                <input
                  id="card-number"
                  type="text"
                  className="input-field"
                  placeholder="4242 4242 4242 4242"
                  readOnly
                />
              </div>
              <div>
                <label htmlFor="card-expiry" className="block text-xs font-medium text-gray-500 mb-1">
                  Expiry
                </label>
                <input
                  id="card-expiry"
                  type="text"
                  className="input-field"
                  placeholder="12/28"
                  readOnly
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="amount-v2" className="block text-sm font-medium text-gray-700 mb-1">
              Amount ($)
            </label>
            <input
              id="amount-v2"
              type="number"
              className="input-field"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              min="0.01"
              step="0.01"
            />
            {parseFloat(amount) > 900 && (
              <p className="mt-1 text-xs text-amber-600 font-medium">
                Amounts over $900 may trigger V2 processor errors
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={handlePayment}
            disabled={loading}
            className="btn-primary w-full"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Processing...
              </span>
            ) : (
              `Pay $${amount} with V2`
            )}
          </button>
        </div>

        {result && <PaymentResultDisplay result={result} />}
      </div>
    );
  }

  return (
    <div className="card">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-100">
          <svg className="h-5 w-5 text-gray-600" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <div>
          <h3 className="font-semibold text-gray-900">Legacy Payment Processor</h3>
          <p className="text-xs text-gray-500">Stable, battle-tested payment engine</p>
        </div>
        <span className="badge-gray ml-auto">Legacy</span>
      </div>

      <div className="space-y-4">
        <div>
          <label htmlFor="amount-legacy" className="block text-sm font-medium text-gray-700 mb-1">
            Amount ($)
          </label>
          <input
            id="amount-legacy"
            type="number"
            className="input-field"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            min="0.01"
            step="0.01"
          />
        </div>

        <button
          type="button"
          onClick={handlePayment}
          disabled={loading}
          className="btn-secondary w-full"
        >
          {loading ? (
            <span className="flex items-center gap-2">
              <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              Processing...
            </span>
          ) : (
            `Pay $${amount} with Legacy`
          )}
        </button>
      </div>

      {result && <PaymentResultDisplay result={result} />}
    </div>
  );
}

function PaymentResultDisplay({ result }: { result: PaymentResult }) {
  if (result.success && result.data) {
    return (
      <div className="mt-4 rounded-lg border border-green-200 bg-green-50 p-4">
        <div className="flex items-center gap-2 mb-2">
          <svg className="h-5 w-5 text-green-600" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span className="font-semibold text-green-800">Payment Successful</span>
        </div>
        <div className="space-y-1 text-sm text-green-700">
          <p>Status: {result.data.status}</p>
          <p>Processor: {result.data.processor}</p>
          <p>Transaction ID: {result.data.transactionId}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
      <div className="flex items-center gap-2 mb-2">
        <svg className="h-5 w-5 text-red-600" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
        </svg>
        <span className="font-semibold text-red-800">Payment Failed</span>
      </div>
      <p className="text-sm text-red-700">{result.error}</p>
    </div>
  );
}
