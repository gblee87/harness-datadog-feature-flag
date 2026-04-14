import { useState, useEffect, useCallback } from 'react';
import { getBooleanFlag, getNumberFlag, trackAction, trackError, setFeatureFlagContext, setRumUser } from '../datadog';
import { FLAG_KEYS } from '../constants/flags';
import type { FlagStatus, UserContext } from '../types';

interface FeedbackMessage {
  text: string;
  type: 'success' | 'error';
}

export default function Admin() {
  const [flags, setFlags] = useState<FlagStatus[]>([]);
  const [activeUserId, setActiveUserId] = useState<string>(
    localStorage.getItem('ff_demo_user_id') ?? '',
  );
  const [customUserId, setCustomUserId] = useState<string>('');
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);

  const refreshFlags = useCallback(() => {
    const flagStatuses: FlagStatus[] = [
      {
        key: FLAG_KEYS.PAYMENT_V2,
        value: getBooleanFlag(FLAG_KEYS.PAYMENT_V2, false),
        type: 'boolean',
      },
      {
        key: FLAG_KEYS.UI_ROLLOUT,
        value: getBooleanFlag(FLAG_KEYS.UI_ROLLOUT, false),
        type: 'boolean',
      },
      {
        key: FLAG_KEYS.UI_ROLLOUT_PERCENT,
        value: getNumberFlag(FLAG_KEYS.UI_ROLLOUT_PERCENT, 0),
        type: 'number',
      },
      {
        key: FLAG_KEYS.PREMIUM_FEATURE,
        value: getBooleanFlag(FLAG_KEYS.PREMIUM_FEATURE, false),
        type: 'boolean',
      },
      {
        key: FLAG_KEYS.PREMIUM_BANNER,
        value: getBooleanFlag(FLAG_KEYS.PREMIUM_BANNER, false),
        type: 'boolean',
      },
    ];
    setFlags(flagStatuses);
  }, []);

  useEffect(() => {
    refreshFlags();
    const interval = setInterval(refreshFlags, 3000);
    return () => clearInterval(interval);
  }, [refreshFlags]);

  const showFeedback = (text: string, type: 'success' | 'error') => {
    setFeedback({ text, type });
    setTimeout(() => setFeedback(null), 3000);
  };

  const applyUser = (userId: string, plan: 'vip' | 'free') => {
    const user: UserContext = { id: userId, plan, region: 'us-east' };
    setFeatureFlagContext({
      targetingKey: user.id,
      plan: user.plan,
      region: user.region,
    });
    setRumUser(user);
    localStorage.setItem('ff_demo_user_id', userId);
    setActiveUserId(userId);
    showFeedback(`User context set to ${userId} (${plan})`, 'success');
  };

  const applyCustomUser = () => {
    if (!customUserId.trim()) return;
    applyUser(customUserId.trim(), 'free');
    setCustomUserId('');
  };

  const handleTrackPageView = () => {
    trackAction('page_view', { page: 'admin', timestamp: Date.now() });
    showFeedback('Page view event sent to Datadog RUM', 'success');
  };

  const handleSimulatePurchase = () => {
    trackAction('purchase', { amount: 99.99, currency: 'USD', userId: activeUserId || 'anonymous' });
    showFeedback('Purchase event ($99.99) sent to Datadog RUM', 'success');
  };

  const handleTestError = () => {
    const error = new Error('Test error from Admin panel');
    trackError(error, { source: 'admin_panel', userId: activeUserId || 'anonymous' });
    showFeedback('Test error sent to Datadog RUM', 'error');
  };

  const getFlagValueDisplay = (flag: FlagStatus) => {
    if (flag.value === undefined) {
      return <span className="badge-gray">undefined</span>;
    }
    if (flag.type === 'boolean') {
      return flag.value ? (
        <span className="badge-green">true</span>
      ) : (
        <span className="badge-red">false</span>
      );
    }
    if (flag.type === 'number') {
      return <span className="badge-blue">{String(flag.value)}</span>;
    }
    return <span className="badge-gray">{String(flag.value)}</span>;
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="page-title">Admin Panel</h1>
        <p className="page-subtitle">
          Monitor flags, simulate users, and trigger test events
        </p>
      </div>

      {feedback && (
        <div
          className={`mb-6 rounded-lg border p-4 flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'border-green-200 bg-green-50 text-green-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <svg className="h-5 w-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          ) : (
            <svg className="h-5 w-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
          )}
          <span className="text-sm font-medium">{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <h3 className="section-title mb-0">Flag Monitor</h3>
              <div className="flex items-center gap-2">
                <span className="status-dot bg-green-500 animate-pulse" />
                <span className="text-xs text-gray-500">Live (3s refresh)</span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="py-3 text-left font-medium text-gray-500">Flag Key</th>
                    <th className="py-3 text-left font-medium text-gray-500">Type</th>
                    <th className="py-3 text-left font-medium text-gray-500">Current Value</th>
                  </tr>
                </thead>
                <tbody>
                  {flags.map((flag) => (
                    <tr key={flag.key} className="border-b border-gray-50 hover:bg-gray-50">
                      <td className="py-3">
                        <code className="rounded bg-gray-100 px-2 py-1 text-xs font-mono text-gray-800">
                          {flag.key}
                        </code>
                      </td>
                      <td className="py-3 text-gray-500">{flag.type}</td>
                      <td className="py-3">{getFlagValueDisplay(flag)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="card">
            <h3 className="section-title">User Simulator</h3>
            <div className="space-y-2 mb-4">
              <button
                type="button"
                onClick={() => applyUser('user-vip', 'vip')}
                className={`w-full rounded-lg border-2 p-3 text-left transition-all ${
                  activeUserId === 'user-vip'
                    ? 'border-purple-500 bg-purple-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-gray-900">user-vip</span>
                  <span className="badge-purple">VIP</span>
                </div>
              </button>
              <button
                type="button"
                onClick={() => applyUser('user-001', 'free')}
                className={`w-full rounded-lg border-2 p-3 text-left transition-all ${
                  activeUserId === 'user-001'
                    ? 'border-primary-500 bg-primary-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-gray-900">user-001</span>
                  <span className="badge-gray">Free</span>
                </div>
              </button>
              <button
                type="button"
                onClick={() => applyUser('user-002', 'free')}
                className={`w-full rounded-lg border-2 p-3 text-left transition-all ${
                  activeUserId === 'user-002'
                    ? 'border-primary-500 bg-primary-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-gray-900">user-002</span>
                  <span className="badge-gray">Free</span>
                </div>
              </button>
            </div>

            <div className="border-t border-gray-100 pt-4">
              <label htmlFor="admin-custom-user" className="block text-xs font-medium text-gray-500 mb-1">
                Custom User ID
              </label>
              <div className="flex gap-2">
                <input
                  id="admin-custom-user"
                  type="text"
                  className="input-field flex-1"
                  value={customUserId}
                  onChange={(e) => setCustomUserId(e.target.value)}
                  placeholder="Enter user ID"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') applyCustomUser();
                  }}
                />
                <button
                  type="button"
                  onClick={applyCustomUser}
                  disabled={!customUserId.trim()}
                  className="btn-primary text-xs"
                >
                  Apply
                </button>
              </div>
            </div>

            {activeUserId && (
              <div className="mt-3 rounded-lg bg-gray-50 p-2 text-center">
                <span className="text-xs text-gray-500">Active: </span>
                <span className="text-xs font-mono font-semibold text-gray-800">{activeUserId}</span>
              </div>
            )}
          </div>

          <div className="card">
            <h3 className="section-title">Event Trigger</h3>
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleTrackPageView}
                className="btn-secondary w-full justify-start gap-2"
              >
                <svg className="h-4 w-4 text-blue-500" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                Track Page View
              </button>

              <button
                type="button"
                onClick={handleSimulatePurchase}
                className="btn-secondary w-full justify-start gap-2"
              >
                <svg className="h-4 w-4 text-green-500" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75M15 10.5a3 3 0 11-6 0 3 3 0 016 0zm3 0h.008v.008H18V10.5zm-12 0h.008v.008H6V10.5z" />
                </svg>
                Simulate Purchase ($99.99)
              </button>

              <button
                type="button"
                onClick={handleTestError}
                className="btn-danger w-full justify-start gap-2"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                </svg>
                Test Error
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
