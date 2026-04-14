import { useState, useEffect, useCallback } from 'react';
import FeatureBoundary from '../../components/FeatureBoundary';
import FlagControl from '../../components/FlagControl';
import PaymentSection from '../../components/PaymentSection';
import TestGuide from '../../components/TestGuide';
import { getBooleanFlag } from '../../datadog';
import { FLAG_KEYS } from '../../constants/flags';

export default function Scenario1() {
  const [flagValue, setFlagValue] = useState<boolean>(false);

  const pollFlag = useCallback(() => {
    const val = getBooleanFlag(FLAG_KEYS.PAYMENT_V2, false);
    setFlagValue(val);
  }, []);

  useEffect(() => {
    pollFlag();
    const interval = setInterval(pollFlag, 3000);
    return () => clearInterval(interval);
  }, [pollFlag]);

  return (
    <div>
      <div className="mb-6">
        <h1 className="page-title">Emergency Kill Switch</h1>
        <p className="page-subtitle">
          Scenario 1 - Instantly toggle between V2 and Legacy payment processors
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
              <code className="rounded bg-primary-100 px-1.5 py-0.5 text-xs font-mono">{FLAG_KEYS.PAYMENT_V2}</code> 플래그는 어떤 결제 프로세서가 활성화되는지 제어합니다.
              활성화하면 V2 결제 프로세서가 트랜잭션을 처리합니다.
              V2에서 에러가 발생하면 (예: 고액 결제 시), 플래그를 즉시 비활성화하여
              안정적인 레거시 프로세서로 전환할 수 있습니다 — 배포 없이 즉시 적용됩니다.
              플래그는 3초마다 폴링되므로, 변경 사항이 거의 즉시 반영됩니다.
            </p>
          </div>
        </div>
      </div>

      <TestGuide
        datadogSetup={['setup.sh 실행 시 자동 완료 (플래그 생성 + 기본값 설정)']}
        steps={[
          { location: 'app', action: '"Feature Flag Enable" 버튼을 클릭합니다', expected: '플래그가 활성화됩니다' },
          { location: 'app', action: 'Flag Status가 ENABLED(초록)으로 바뀌는지 확인합니다', expected: '최대 5초 내 반영' },
          { location: 'app', action: 'Active Processor가 "V2 Modern Processor"로 표시되는지 확인합니다', expected: 'V2 프로세서 활성' },
          { location: 'app', action: '금액에 1000을 입력하고 결제를 실행합니다', expected: '에러가 발생합니다 (V2는 900 초과 시 실패)' },
          { location: 'app', action: '"Kill Switch" 버튼(빨간색)을 클릭합니다', expected: '플래그가 즉시 비활성화됩니다' },
          { location: 'app', action: '"Legacy Processor"로 자동 전환되는지 확인합니다', expected: 'Flag Status: DISABLED' },
          { location: 'app', action: '같은 금액(1000)으로 다시 결제합니다', expected: '정상 성공합니다 (Legacy는 항상 성공)' },
        ]}
      />

      <FlagControl
        flagKey={FLAG_KEYS.PAYMENT_V2}
        options={[
          { label: 'Feature Flag Enable', variantKey: 'enabled' },
          { label: 'Kill Switch', variantKey: 'disabled', danger: true },
        ]}
        currentValue={flagValue}
      />

      <div className="mb-6">
        <div className="card">
          <h3 className="section-title">Flag Status</h3>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <span className={`status-dot ${flagValue ? 'bg-green-500' : 'bg-red-500'}`} />
              <span className="text-sm font-medium text-gray-700">
                {FLAG_KEYS.PAYMENT_V2}
              </span>
            </div>
            <span className={flagValue ? 'badge-green' : 'badge-red'}>
              {flagValue ? 'ENABLED' : 'DISABLED'}
            </span>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <svg className="h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
            </svg>
            <span className="text-xs text-gray-500">Auto-refreshing every 3 seconds</span>
          </div>
        </div>
      </div>

      <div className="mb-6">
        <div className="card">
          <h3 className="section-title">Active Processor</h3>
          <div className="flex items-center gap-3">
            {flagValue ? (
              <>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-100">
                  <svg className="h-5 w-5 text-primary-600" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z" />
                  </svg>
                </div>
                <div>
                  <p className="font-semibold text-gray-900">V2 Modern Processor</p>
                  <p className="text-xs text-gray-500">New engine with advanced fraud detection</p>
                </div>
              </>
            ) : (
              <>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-100">
                  <svg className="h-5 w-5 text-gray-600" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div>
                  <p className="font-semibold text-gray-900">Legacy Processor</p>
                  <p className="text-xs text-gray-500">Stable, battle-tested payment engine</p>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <h3 className="section-title">Execute Payment</h3>
      <FeatureBoundary
        flag={FLAG_KEYS.PAYMENT_V2}
        enabled={<PaymentSection useV2={true} />}
        disabled={<PaymentSection useV2={false} />}
      />
    </div>
  );
}
