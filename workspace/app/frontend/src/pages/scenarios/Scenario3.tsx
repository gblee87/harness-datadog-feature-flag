import { useState, useEffect, useCallback } from 'react';
import FlagControl from '../../components/FlagControl';
import TestGuide from '../../components/TestGuide';
import { getBooleanFlag, setFeatureFlagContext, setRumUser, trackAction } from '../../datadog';
import { FLAG_KEYS } from '../../constants/flags';
import type { UserContext } from '../../types';

interface UserPreset {
  label: string;
  context: UserContext;
}

const USER_PRESETS: UserPreset[] = [
  { label: 'user-vip (VIP)', context: { id: 'user-vip', plan: 'vip', region: 'us-east' } },
  { label: 'user-001 (Free)', context: { id: 'user-001', plan: 'free', region: 'us-west' } },
  { label: 'user-002 (Free)', context: { id: 'user-002', plan: 'free', region: 'eu-west' } },
];

export default function Scenario3() {
  const [selectedUser, setSelectedUser] = useState<UserContext | null>(null);
  const [customUserId, setCustomUserId] = useState<string>('');
  const [isPremium, setIsPremium] = useState<boolean>(false);

  const pollFlag = useCallback(() => {
    const val = getBooleanFlag(FLAG_KEYS.PREMIUM_FEATURE, false);
    setIsPremium(val);
  }, []);

  useEffect(() => {
    pollFlag();
    const interval = setInterval(pollFlag, 3000);
    return () => clearInterval(interval);
  }, [pollFlag]);

  const selectUser = (user: UserContext) => {
    setSelectedUser(user);
    setFeatureFlagContext({
      targetingKey: user.id,
      plan: user.plan,
      region: user.region,
    });
    setRumUser(user);
    trackAction('user_context_changed', { userId: user.id, plan: user.plan });
  };

  const applyCustomUser = () => {
    if (!customUserId.trim()) return;
    const user: UserContext = {
      id: customUserId.trim(),
      plan: 'free',
      region: 'us-east',
    };
    selectUser(user);
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="page-title">User Targeting</h1>
        <p className="page-subtitle">
          Scenario 3 - Deliver different experiences based on user attributes
        </p>
      </div>

      <div className="explanation-panel">
        <div className="flex items-start gap-3">
          <svg className="h-5 w-5 text-primary-600 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z" />
          </svg>
          <div>
            <h3 className="font-semibold text-primary-900 mb-1">동작 방식</h3>
            <p className="text-sm text-primary-700 leading-relaxed">
              <code className="rounded bg-primary-100 px-1.5 py-0.5 text-xs font-mono">{FLAG_KEYS.PREMIUM_FEATURE}</code> 플래그는 사용자 속성 기반 타겟팅을 구현합니다.
              플래그가 활성화된 상태에서 VIP 사용자를 선택하면, 프리미엄 대시보드가 표시됩니다.
              Free 사용자는 기본 대시보드와 &quot;Upgrade to VIP&quot; 안내를 봅니다.
              플래그 자체가 비활성화되면 모든 사용자가 기본 대시보드를 봅니다.
              Context는 OpenFeature와 Datadog RUM에 동시 전송되어, 세션별 분석이 가능합니다.
            </p>
          </div>
        </div>
      </div>

      <TestGuide
        datadogSetup={['setup.sh 실행 시 자동 완료 (premium_feature 플래그 + 기본값 false)']}
        steps={[
          { location: 'app', action: '"Premium 활성화" 버튼을 클릭합니다', expected: 'premium_feature → enabled' },
          { location: 'app', action: '"user-vip (VIP)" 프리셋 버튼을 클릭합니다', expected: 'Context에 plan: vip 설정' },
          { location: 'app', action: 'Current Context에 Plan: VIP가 표시되는지 확인합니다', expected: 'VIP 뱃지' },
          { location: 'app', action: '오른쪽에 보라색 "Premium Dashboard"가 표시되는지 확인합니다', expected: '프리미엄 기능 표시' },
          { location: 'app', action: '"user-001 (Free)" 프리셋 버튼을 클릭합니다', expected: 'Context에 plan: free 설정' },
          { location: 'app', action: '회색 "Standard Dashboard"와 "Upgrade to VIP" 안내가 표시되는지 확인합니다', expected: '기본 기능만' },
          { location: 'app', action: '"Premium 비활성화" 버튼을 클릭합니다', expected: 'premium_feature → disabled' },
          { location: 'app', action: 'VIP 사용자도 Standard Dashboard가 되는지 확인합니다', expected: '전체 비활성' },
        ]}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <FlagControl
            flagKey={FLAG_KEYS.PREMIUM_FEATURE}
            options={[
              { label: 'Premium 활성화', variantKey: 'enabled' },
              { label: 'Premium 비활성화', variantKey: 'disabled' },
            ]}
            currentValue={isPremium}
          />

          <div className="card mb-6">
            <h3 className="section-title">Select User</h3>
            <div className="space-y-2">
              {USER_PRESETS.map((preset) => (
                <button
                  key={preset.context.id}
                  type="button"
                  onClick={() => selectUser(preset.context)}
                  className={`w-full rounded-lg border-2 p-3 text-left transition-all ${
                    selectedUser?.id === preset.context.id
                      ? 'border-primary-500 bg-primary-50'
                      : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-gray-900">{preset.context.id}</p>
                      <p className="text-xs text-gray-500">
                        {preset.context.plan.toUpperCase()} / {preset.context.region}
                      </p>
                    </div>
                    {preset.context.plan === 'vip' ? (
                      <span className="badge-purple">VIP</span>
                    ) : (
                      <span className="badge-gray">Free</span>
                    )}
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-4 border-t border-gray-100 pt-4">
              <label htmlFor="custom-user" className="block text-sm font-medium text-gray-700 mb-1">
                Custom User ID
              </label>
              <div className="flex gap-2">
                <input
                  id="custom-user"
                  type="text"
                  className="input-field flex-1"
                  value={customUserId}
                  onChange={(e) => setCustomUserId(e.target.value)}
                  placeholder="Enter custom ID"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') applyCustomUser();
                  }}
                />
                <button
                  type="button"
                  onClick={applyCustomUser}
                  disabled={!customUserId.trim()}
                  className="btn-secondary"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>

          {selectedUser && (
            <div className="card">
              <h3 className="section-title">Current Context</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">User ID</span>
                  <span className="font-mono font-medium text-gray-900">{selectedUser.id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Plan</span>
                  <span className={selectedUser.plan === 'vip' ? 'badge-purple' : 'badge-gray'}>
                    {selectedUser.plan.toUpperCase()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Region</span>
                  <span className="font-mono text-gray-700">{selectedUser.region}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-gray-100">
                  <span className="text-gray-500">Premium Flag</span>
                  <span className={isPremium ? 'badge-green' : 'badge-red'}>
                    {isPremium ? 'ON' : 'OFF'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Premium Access</span>
                  <span className={isPremium && selectedUser.plan === 'vip' ? 'badge-green' : 'badge-red'}>
                    {isPremium && selectedUser.plan === 'vip' ? 'GRANTED' : 'DENIED'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-2">
          {!selectedUser ? (
            <div className="card flex flex-col items-center justify-center py-16">
              <svg className="h-16 w-16 text-gray-300 mb-4" fill="none" viewBox="0 0 24 24" strokeWidth={1} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
              </svg>
              <p className="text-gray-500 font-medium">Select a user to view their experience</p>
              <p className="text-sm text-gray-400 mt-1">Choose from presets or enter a custom ID</p>
            </div>
          ) : isPremium && selectedUser.plan === 'vip' ? (
            <PremiumDashboard user={selectedUser} />
          ) : (
            <StandardDashboard user={selectedUser} />
          )}
        </div>
      </div>
    </div>
  );
}

function PremiumDashboard({ user }: { user: UserContext }) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl gradient-premium p-6 text-white shadow-lg">
        <div className="flex items-center gap-3 mb-4">
          <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 00-2.455 2.456z" />
          </svg>
          <div>
            <h3 className="text-xl font-bold">Premium Dashboard</h3>
            <p className="text-purple-200 text-sm">Welcome back, {user.id}</p>
          </div>
          <span className="ml-auto rounded-full bg-white/20 px-4 py-1 text-sm font-semibold">VIP</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="card border-purple-100">
          <div className="flex items-center gap-2 mb-2">
            <svg className="h-5 w-5 text-purple-500" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941" />
            </svg>
            <span className="text-sm font-medium text-gray-700">Advanced Analytics</span>
          </div>
          <p className="text-2xl font-bold text-gray-900">$24,580</p>
          <p className="text-xs text-green-600 font-medium">+12.5% this month</p>
        </div>

        <div className="card border-purple-100">
          <div className="flex items-center gap-2 mb-2">
            <svg className="h-5 w-5 text-purple-500" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75z" />
            </svg>
            <span className="text-sm font-medium text-gray-700">Priority Support</span>
          </div>
          <p className="text-2xl font-bold text-gray-900">24/7</p>
          <p className="text-xs text-purple-600 font-medium">Dedicated team</p>
        </div>

        <div className="card border-purple-100">
          <div className="flex items-center gap-2 mb-2">
            <svg className="h-5 w-5 text-purple-500" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
            </svg>
            <span className="text-sm font-medium text-gray-700">Premium Security</span>
          </div>
          <p className="text-2xl font-bold text-gray-900">AES-256</p>
          <p className="text-xs text-purple-600 font-medium">End-to-end encrypted</p>
        </div>

        <div className="card border-purple-100">
          <div className="flex items-center gap-2 mb-2">
            <svg className="h-5 w-5 text-purple-500" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5M9 11.25v1.5M12 9v3.75m3-6v6" />
            </svg>
            <span className="text-sm font-medium text-gray-700">Custom Reports</span>
          </div>
          <p className="text-2xl font-bold text-gray-900">Unlimited</p>
          <p className="text-xs text-purple-600 font-medium">Export in any format</p>
        </div>
      </div>

      <div className="card border-purple-100">
        <h4 className="font-semibold text-gray-900 mb-3">Exclusive Premium Features</h4>
        <div className="space-y-2">
          {['Real-time transaction monitoring', 'AI-powered fraud detection', 'Custom webhook integrations', 'Multi-currency support'].map((feature) => (
            <div key={feature} className="flex items-center gap-2">
              <svg className="h-4 w-4 text-purple-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="text-sm text-gray-700">{feature}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function StandardDashboard({ user }: { user: UserContext }) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-gray-100 p-6">
        <div className="flex items-center gap-3 mb-2">
          <svg className="h-8 w-8 text-gray-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
          </svg>
          <div>
            <h3 className="text-xl font-bold text-gray-900">Standard Dashboard</h3>
            <p className="text-gray-500 text-sm">Welcome, {user.id}</p>
          </div>
          <span className="badge-gray ml-auto">Free</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="card">
          <span className="text-sm font-medium text-gray-500">Total Transactions</span>
          <p className="text-2xl font-bold text-gray-900 mt-1">1,234</p>
        </div>
        <div className="card">
          <span className="text-sm font-medium text-gray-500">This Month</span>
          <p className="text-2xl font-bold text-gray-900 mt-1">$4,567</p>
        </div>
      </div>

      <div className="card">
        <h4 className="font-semibold text-gray-900 mb-3">Available Features</h4>
        <div className="space-y-2">
          {['Basic transaction history', 'Standard reporting'].map((feature) => (
            <div key={feature} className="flex items-center gap-2">
              <svg className="h-4 w-4 text-green-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="text-sm text-gray-700">{feature}</span>
            </div>
          ))}
          {['Advanced analytics', 'Priority support', 'Custom reports', 'AI fraud detection'].map((feature) => (
            <div key={feature} className="flex items-center gap-2">
              <svg className="h-4 w-4 text-gray-300 flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
              </svg>
              <span className="text-sm text-gray-400">{feature}</span>
              <span className="badge-purple text-[10px]">VIP</span>
            </div>
          ))}
        </div>
        <div className="mt-4 rounded-lg bg-purple-50 border border-purple-200 p-3">
          <p className="text-sm text-purple-700 font-medium">
            Upgrade to VIP to unlock all premium features
          </p>
        </div>
      </div>
    </div>
  );
}
