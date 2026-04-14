import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { getSetupStatus, getBooleanFlag, getNumberFlag } from '../datadog';
import type { SetupStatus } from '../datadog';
import { FLAG_KEYS } from '../constants/flags';
import type { FlagStatus } from '../types';

interface ScenarioCard {
  id: string;
  title: string;
  description: string;
  path: string;
  flagKey: string;
  flagType: string;
  color: string;
}

const scenarios: ScenarioCard[] = [
  {
    id: 'S1',
    title: 'Emergency Kill Switch',
    description: 'Instantly disable V2 payment processor and fall back to legacy when issues are detected.',
    path: '/scenario/1',
    flagKey: FLAG_KEYS.PAYMENT_V2,
    flagType: 'boolean',
    color: 'bg-red-100 text-red-600 border-red-200',
  },
  {
    id: 'S2',
    title: 'Progressive Rollout',
    description: 'Gradually roll out new UI to increasing percentages of users using hash-based bucketing.',
    path: '/scenario/2',
    flagKey: FLAG_KEYS.UI_ROLLOUT_PERCENT,
    flagType: 'number',
    color: 'bg-blue-100 text-blue-600 border-blue-200',
  },
  {
    id: 'S3',
    title: 'User Targeting',
    description: 'Deliver different experiences based on user attributes like VIP status.',
    path: '/scenario/3',
    flagKey: FLAG_KEYS.PREMIUM_FEATURE,
    flagType: 'boolean',
    color: 'bg-purple-100 text-purple-600 border-purple-200',
  },
  {
    id: 'S4',
    title: 'A/B Test Banner',
    description: 'Compare Premium vs Standard banner variants and track impressions through RUM.',
    path: '/scenario/4',
    flagKey: FLAG_KEYS.PREMIUM_BANNER,
    flagType: 'boolean',
    color: 'bg-green-100 text-green-600 border-green-200',
  },
];

function StatusIcon({ ok }: { ok: boolean }) {
  if (ok) {
    return (
      <svg className="h-5 w-5 text-green-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    );
  }
  return (
    <svg className="h-5 w-5 text-gray-300 flex-shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
}

interface LiveStatus {
  connected: boolean;
  flagCount: number;
  rumAppCount: number;
}

export default function Home() {
  const [setup, setSetup] = useState<SetupStatus | null>(null);
  const [liveStatus, setLiveStatus] = useState<LiveStatus | null>(null);
  const [flags, setFlags] = useState<FlagStatus[]>([]);
  const [cleanupStatus, setCleanupStatus] = useState<string | null>(null);
  const [cleaning, setCleaning] = useState(false);

  const refresh = useCallback(() => {
    setSetup(getSetupStatus());
    setFlags([
      { key: FLAG_KEYS.PAYMENT_V2, value: getBooleanFlag(FLAG_KEYS.PAYMENT_V2, false), type: 'boolean' },
      { key: FLAG_KEYS.UI_ROLLOUT_PERCENT, value: getNumberFlag(FLAG_KEYS.UI_ROLLOUT_PERCENT, 0), type: 'number' },
      { key: FLAG_KEYS.PREMIUM_FEATURE, value: getBooleanFlag(FLAG_KEYS.PREMIUM_FEATURE, false), type: 'boolean' },
      { key: FLAG_KEYS.PREMIUM_BANNER, value: getBooleanFlag(FLAG_KEYS.PREMIUM_BANNER, false), type: 'boolean' },
    ]);

    // Backend에서 실제 Datadog 리소스 상태 확인
    fetch('/api/v1/flags/status')
      .then((res) => res.json())
      .then((data: LiveStatus) => setLiveStatus(data))
      .catch(() => setLiveStatus(null));
  }, []);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 3000);
    return () => clearInterval(interval);
  }, [refresh]);

  const handleCleanup = async () => {
    if (!confirm('정말 삭제하시겠습니까? Datadog에서 Feature Flags와 RUM Application이 삭제됩니다.')) return;

    setCleaning(true);
    setCleanupStatus(null);

    try {
      const response = await fetch('/api/v1/cleanup', { method: 'POST' });
      const result: { error?: string; message?: string } = await response.json();
      if (result.error) {
        setCleanupStatus(`오류: ${result.error}`);
      } else {
        setCleanupStatus(`클린업 완료: ${result.message || 'Feature Flags 삭제됨, RUM App 삭제됨'}`);
      }
    } catch {
      setCleanupStatus('네트워크 오류가 발생했습니다');
    } finally {
      setCleaning(false);
    }
  };

  const getFlagDisplay = (flag: FlagStatus) => {
    if (flag.type === 'boolean') {
      return flag.value ? <span className="badge-green">true</span> : <span className="badge-red">false</span>;
    }
    return <span className="badge-blue">{String(flag.value)}</span>;
  };

  return (
    <div className="space-y-8">
      {/* Hero */}
      <div className="rounded-2xl bg-gradient-to-br from-primary-600 via-primary-700 to-purple-700 p-8 text-white shadow-xl">
        <div className="flex items-center gap-4 mb-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-white/15">
            <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 3v1.5M3 21v-6m0 0l2.77-.693a9 9 0 016.208.682l.108.054a9 9 0 006.086.71l3.114-.732a48.524 48.524 0 01-.005-10.499l-3.11.732a9 9 0 01-6.085-.711l-.108-.054a9 9 0 00-6.208-.682L3 4.5M3 15V4.5" />
            </svg>
          </div>
          <div>
            <h1 className="text-3xl font-bold">Datadog Feature Flag Demo</h1>
            <p className="text-primary-200 mt-1">Interactive scenarios powered by OpenFeature + Datadog RUM</p>
          </div>
        </div>
        <p className="text-primary-100 text-sm leading-relaxed max-w-2xl">
          Explore real-world feature flag patterns integrated with Datadog Real User Monitoring.
          Toggle flags in the Datadog dashboard and watch the app react in real-time.
        </p>
      </div>

      {/* Setup Status */}
      {setup && (
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="section-title mb-0">Setup Status</h2>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
              liveStatus?.connected
                ? 'bg-green-100 text-green-700'
                : 'bg-yellow-100 text-yellow-700'
            }`}>
              {liveStatus?.connected ? 'Datadog Connected' : 'Not Connected'}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="flex items-center gap-3 rounded-lg border border-gray-100 p-3">
              <StatusIcon ok={liveStatus != null && liveStatus.rumAppCount > 0} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-700">RUM Application</p>
                <p className="text-xs text-gray-500 font-mono truncate">
                  {liveStatus?.rumAppCount ? `FF Harness Demo (${liveStatus.rumAppCount}개)` : '삭제됨 — setup.sh 실행 필요'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-lg border border-gray-100 p-3">
              <StatusIcon ok={liveStatus != null && liveStatus.flagCount > 0} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-700">Feature Flags</p>
                <p className="text-xs text-gray-500 font-mono">
                  {liveStatus?.flagCount ? `${liveStatus.flagCount}개 등록됨` : '삭제됨'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-lg border border-gray-100 p-3">
              <StatusIcon ok={setup.rumInitialized} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-700">RUM SDK</p>
                <p className="text-xs text-gray-500">
                  {setup.rumInitialized ? 'Initialized' : 'Not initialized'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-lg border border-gray-100 p-3">
              <StatusIcon ok={setup.featureFlagsInitialized} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-700">Feature Flags SDK</p>
                <p className="text-xs text-gray-500">
                  {setup.featureFlagsInitialized ? 'Connected' : 'Not connected'}
                </p>
              </div>
            </div>
          </div>
          {!setup.apiKeyConfigured && (
            <div className="mt-4 rounded-lg border border-yellow-200 bg-yellow-50 p-4">
              <p className="text-sm text-yellow-800 font-medium mb-2">Quick Start</p>
              <div className="text-xs text-yellow-700 font-mono space-y-1">
                <p>1. Add DD_API_KEY and DD_APP_KEY to .env</p>
                <p>2. Run: <span className="bg-yellow-100 px-1.5 py-0.5 rounded">bash setup.sh</span></p>
                <p>3. Run: <span className="bg-yellow-100 px-1.5 py-0.5 rounded">npm run dev</span></p>
              </div>
            </div>
          )}
          <div className="mt-3 flex items-center gap-2 text-xs text-gray-400">
            <span>Site: {setup.site}</span>
            <span>|</span>
            <span>Env: {setup.env}</span>
          </div>
        </div>
      )}

      {/* Architecture */}
      <div className="card">
        <h2 className="section-title">Architecture</h2>
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-6 font-mono text-xs leading-relaxed text-gray-600 overflow-x-auto">
          <pre className="whitespace-pre">{`
  Browser (React App)                   Datadog Platform
 ┌──────────────────────┐             ┌──────────────────────┐
 │                      │  RUM Events │                      │
 │  S1: Kill Switch     │────────────▶│  RUM Dashboard       │
 │  S2: Rollout         │             │   - Sessions         │
 │  S3: Targeting       │  Flag Eval  │   - Errors           │
 │  S4: A/B Banner      │◀───────────│   - Actions          │
 │                      │  (3s poll)  │                      │
 │  Datadog RUM SDK     │             │  Feature Flags       │
 │  + OpenFeature       │             │   - Flag Management  │
 └─────────┬────────────┘             │   - Targeting Rules  │
           │ REST API                  └──────────┬───────────┘
           ▼                                      │
 ┌──────────────────────┐                         │
 │  Spring Boot API     │   APM Traces            │
 │  /api/v1/payment     │─── dd-agent ────────────┘
 │  /api/v1/user-context│
 └──────────────────────┘`}</pre>
        </div>
      </div>

      {/* Flag Configuration Table */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h2 className="section-title mb-0">Flag Configuration</h2>
          <div className="flex items-center gap-2">
            <span className="status-dot bg-green-500 animate-pulse" />
            <span className="text-xs text-gray-500">Live (3s refresh)</span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="py-3 text-left font-medium text-gray-500">Scenario</th>
                <th className="py-3 text-left font-medium text-gray-500">Flag Key</th>
                <th className="py-3 text-left font-medium text-gray-500">Type</th>
                <th className="py-3 text-left font-medium text-gray-500">Current Value</th>
              </tr>
            </thead>
            <tbody>
              {scenarios.map((scenario) => {
                const flag = flags.find((f) => f.key === scenario.flagKey);
                return (
                  <tr key={scenario.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="py-3">
                      <Link to={scenario.path} className="flex items-center gap-2 hover:text-primary-600">
                        <span className={`flex h-6 w-6 items-center justify-center rounded text-[10px] font-bold ${scenario.color}`}>
                          {scenario.id}
                        </span>
                        <span className="font-medium text-gray-900">{scenario.title}</span>
                      </Link>
                    </td>
                    <td className="py-3">
                      <code className="rounded bg-gray-100 px-2 py-1 text-xs font-mono text-gray-800">
                        {scenario.flagKey}
                      </code>
                    </td>
                    <td className="py-3 text-gray-500">{scenario.flagType}</td>
                    <td className="py-3">{flag ? getFlagDisplay(flag) : <span className="badge-gray">-</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Scenario Cards */}
      <div>
        <h2 className="section-title">Scenarios</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {scenarios.map((scenario) => (
            <Link key={scenario.path} to={scenario.path} className="card-hover group">
              <div className="flex items-start gap-4">
                <div className={`flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl border ${scenario.color}`}>
                  <span className="text-lg font-bold">{scenario.id}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-gray-900 group-hover:text-primary-700 transition-colors">
                    {scenario.title}
                  </h3>
                  <p className="mt-1 text-sm text-gray-500 leading-relaxed">{scenario.description}</p>
                  <p className="mt-2 text-xs text-gray-400 font-mono">{scenario.flagKey}</p>
                </div>
                <svg className="h-5 w-5 flex-shrink-0 text-gray-300 group-hover:text-primary-500 transition-colors mt-1" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                </svg>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Cleanup */}
      <div className="mt-8">
        <div className="card border-red-200">
          <h2 className="section-title text-red-600">데모 환경 클린업</h2>
          <p className="text-sm text-gray-500 mb-4">
            Datadog에 생성된 Feature Flags(4개)와 RUM Application을 삭제합니다.
            setup.sh를 다시 실행하면 재생성됩니다.
          </p>
          <button
            type="button"
            onClick={handleCleanup}
            disabled={cleaning}
            className="btn-danger"
          >
            {cleaning ? '삭제 중...' : '데모 환경 삭제'}
          </button>
          {cleanupStatus && (
            <p className={`mt-3 text-sm font-medium ${cleanupStatus.includes('오류') ? 'text-red-600' : 'text-green-600'}`}>
              {cleanupStatus}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
