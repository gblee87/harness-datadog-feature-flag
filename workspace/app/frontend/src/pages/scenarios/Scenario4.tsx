import { useState, useEffect, useCallback } from 'react';
import FeatureBoundary from '../../components/FeatureBoundary';
import FlagControl from '../../components/FlagControl';
import PremiumBanner from '../../components/PremiumBanner';
import StandardBanner from '../../components/StandardBanner';
import TestGuide from '../../components/TestGuide';
import { getBooleanFlag } from '../../datadog';
import { FLAG_KEYS } from '../../constants/flags';

interface VariantMetrics {
  impressions: number;
  clicks: number;
}

interface EventEntry {
  timestamp: string;
  event: string;
  variant: string;
}

export default function Scenario4() {
  const [bannerEnabled, setBannerEnabled] = useState(false);
  const [metrics, setMetrics] = useState<Record<string, VariantMetrics>>({
    premium: { impressions: 0, clicks: 0 },
    standard: { impressions: 0, clicks: 0 },
  });
  const [eventLog, setEventLog] = useState<EventEntry[]>([]);

  const pollFlag = useCallback(() => {
    setBannerEnabled(getBooleanFlag(FLAG_KEYS.PREMIUM_BANNER, false));
  }, []);

  useEffect(() => {
    pollFlag();
    const interval = setInterval(pollFlag, 3000);
    return () => clearInterval(interval);
  }, [pollFlag]);

  const addEvent = (event: string, variant: string) => {
    const entry: EventEntry = {
      timestamp: new Date().toLocaleTimeString('ko-KR', { hour12: false }),
      event,
      variant,
    };
    setEventLog((prev) => [entry, ...prev].slice(0, 20));
  };

  const recordImpression = (variant: string) => {
    setMetrics((prev) => ({
      ...prev,
      [variant]: { ...prev[variant], impressions: prev[variant].impressions + 1 },
    }));
    addEvent('banner_impression', variant);
  };

  const recordClick = (variant: string) => {
    setMetrics((prev) => ({
      ...prev,
      [variant]: { ...prev[variant], clicks: prev[variant].clicks + 1 },
    }));
    addEvent('banner_click', variant);
  };

  const getCtr = (m: VariantMetrics): string => {
    if (m.impressions === 0) return '0.0';
    return ((m.clicks / m.impressions) * 100).toFixed(1);
  };

  const premiumCtr = parseFloat(getCtr(metrics.premium));
  const standardCtr = parseFloat(getCtr(metrics.standard));

  return (
    <div>
      <div className="mb-6">
        <h1 className="page-title">A/B Test Banner + RUM Analytics</h1>
        <p className="page-subtitle">
          Scenario 4 - Compare banner variants and measure CTR with RUM tracking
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
              <code className="rounded bg-primary-100 px-1.5 py-0.5 text-xs font-mono">{FLAG_KEYS.PREMIUM_BANNER}</code> 플래그는 프로모션 배너의 A/B 테스트를 제어합니다.
              활성화하면 Premium 배너(20% 할인), 비활성화하면 Standard 배너(5% 할인)가 표시됩니다.
              각 배너는 노출 시 <code className="rounded bg-primary-100 px-1.5 py-0.5 text-xs font-mono">banner_impression</code>,
              클릭 시 <code className="rounded bg-primary-100 px-1.5 py-0.5 text-xs font-mono">banner_click</code> 이벤트를 전송합니다.
              아래 RUM Metrics에서 variant별 CTR(클릭률)을 실시간으로 비교할 수 있습니다.
            </p>
          </div>
        </div>
      </div>

      <TestGuide
        datadogSetup={['setup.sh 실행 시 자동 완료']}
        steps={[
          { location: 'app', action: '"Premium ON" 버튼을 클릭합니다', expected: 'Premium Banner 표시 + impression +1' },
          { location: 'app', action: '배너를 3회 클릭합니다', expected: 'Premium clicks 3, CTR 계산' },
          { location: 'app', action: '"Standard ON" 버튼을 클릭합니다', expected: 'Standard Banner 표시 + impression +1' },
          { location: 'app', action: '배너를 1회 클릭합니다', expected: 'Standard clicks 1' },
          { location: 'app', action: 'RUM Metrics에서 CTR 비교', expected: 'Premium CTR > Standard CTR' },
          { location: 'app', action: 'Event Log에서 이벤트 흐름 확인', expected: '시간순 impression/click 기록' },
        ]}
      />

      <FlagControl
        flagKey={FLAG_KEYS.PREMIUM_BANNER}
        options={[
          { label: 'Premium ON', variantKey: 'enabled' },
          { label: 'Standard ON', variantKey: 'disabled' },
        ]}
        currentValue={bannerEnabled}
      />

      {/* Live Banner */}
      <div className="mb-6">
        <h3 className="section-title">Live Banner (Flag-Controlled)</h3>
        <FeatureBoundary
          flag={FLAG_KEYS.PREMIUM_BANNER}
          enabled={
            <PremiumBanner
              onImpression={() => recordImpression('premium')}
              onClick={() => recordClick('premium')}
            />
          }
          disabled={
            <StandardBanner
              onImpression={() => recordImpression('standard')}
              onClick={() => recordClick('standard')}
            />
          }
        />
      </div>

      {/* RUM Metrics Dashboard */}
      <div className="mb-6">
        <h3 className="section-title">RUM Metrics</h3>
        <div className="grid grid-cols-2 gap-4">
          {/* Premium (A) */}
          <div className={`card border-2 ${premiumCtr >= standardCtr && metrics.premium.impressions > 0 ? 'border-purple-300 bg-purple-50/30' : 'border-gray-200'}`}>
            <div className="flex items-center gap-2 mb-4">
              <span className="badge-purple">Variant A</span>
              <span className="text-sm font-medium text-gray-700">Premium</span>
              {premiumCtr > standardCtr && metrics.premium.impressions > 0 && (
                <span className="ml-auto text-xs font-bold text-purple-600">WINNING</span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div>
                <p className="text-2xl font-bold text-gray-900" data-testid="premium-impressions">{metrics.premium.impressions}</p>
                <p className="text-xs text-gray-500">Impressions</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-900" data-testid="premium-clicks">{metrics.premium.clicks}</p>
                <p className="text-xs text-gray-500">Clicks</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-purple-600" data-testid="premium-ctr">{getCtr(metrics.premium)}%</p>
                <p className="text-xs text-gray-500">CTR</p>
              </div>
            </div>
          </div>

          {/* Standard (B) */}
          <div className={`card border-2 ${standardCtr > premiumCtr && metrics.standard.impressions > 0 ? 'border-blue-300 bg-blue-50/30' : 'border-gray-200'}`}>
            <div className="flex items-center gap-2 mb-4">
              <span className="badge-blue">Variant B</span>
              <span className="text-sm font-medium text-gray-700">Standard</span>
              {standardCtr > premiumCtr && metrics.standard.impressions > 0 && (
                <span className="ml-auto text-xs font-bold text-blue-600">WINNING</span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div>
                <p className="text-2xl font-bold text-gray-900" data-testid="standard-impressions">{metrics.standard.impressions}</p>
                <p className="text-xs text-gray-500">Impressions</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-900" data-testid="standard-clicks">{metrics.standard.clicks}</p>
                <p className="text-xs text-gray-500">Clicks</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-blue-600" data-testid="standard-ctr">{getCtr(metrics.standard)}%</p>
                <p className="text-xs text-gray-500">CTR</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Event Log */}
      <div className="mb-6">
        <h3 className="section-title">Event Log</h3>
        <div className="card max-h-64 overflow-y-auto">
          {eventLog.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-4">
              배너가 표시되거나 클릭되면 이벤트가 기록됩니다
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="py-2 text-left font-medium text-gray-500 w-24">Time</th>
                  <th className="py-2 text-left font-medium text-gray-500">Event</th>
                  <th className="py-2 text-left font-medium text-gray-500">Variant</th>
                </tr>
              </thead>
              <tbody>
                {eventLog.map((entry, i) => (
                  <tr key={`${entry.timestamp}-${i}`} className="border-b border-gray-50">
                    <td className="py-1.5 font-mono text-xs text-gray-500">{entry.timestamp}</td>
                    <td className="py-1.5">
                      <code className={`rounded px-1.5 py-0.5 text-xs font-mono ${
                        entry.event === 'banner_click'
                          ? 'bg-green-100 text-green-700'
                          : 'bg-blue-100 text-blue-700'
                      }`}>
                        {entry.event}
                      </code>
                    </td>
                    <td className="py-1.5">
                      <span className={entry.variant === 'premium' ? 'badge-purple' : 'badge-blue'}>
                        {entry.variant}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
