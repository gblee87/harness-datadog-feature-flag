import { useState, useEffect, useCallback } from 'react';
import FlagControl from '../../components/FlagControl';
import TestGuide from '../../components/TestGuide';
import { getNumberFlag } from '../../datadog';
import { FLAG_KEYS } from '../../constants/flags';

function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return Math.abs(hash);
}

function isInRollout(userId: string, percent: number): boolean {
  return (hashCode(userId) % 100) < percent;
}

function getBucket(userId: string): number {
  return hashCode(userId) % 100;
}

export default function Scenario2() {
  const [userId, setUserId] = useState<string>('bob-001');
  const [rolloutPercent, setRolloutPercent] = useState<number>(0);
  const [userBucket, setUserBucket] = useState<number>(getBucket('bob-001'));
  const [inRollout, setInRollout] = useState<boolean>(false);

  const pollFlag = useCallback(() => {
    const percent = getNumberFlag(FLAG_KEYS.UI_ROLLOUT_PERCENT, 0);
    setRolloutPercent(percent);
  }, []);

  useEffect(() => {
    pollFlag();
    const interval = setInterval(pollFlag, 3000);
    return () => clearInterval(interval);
  }, [pollFlag]);

  useEffect(() => {
    const bucket = getBucket(userId);
    setUserBucket(bucket);
    setInRollout(isInRollout(userId, rolloutPercent));
  }, [userId, rolloutPercent]);

  // 버킷이 고르게 분포되도록 선정 (1, 4, 21, 34, 73, 97)
  const sampleUsers = ['bob-001', 'alice-001', 'tester-001', 'alice-010', 'dev-001', 'user-001'];

  return (
    <div>
      <div className="mb-6">
        <h1 className="page-title">Progressive Rollout</h1>
        <p className="page-subtitle">
          Scenario 2 - Gradually roll out new UI to increasing percentages of users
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
              <code className="rounded bg-primary-100 px-1.5 py-0.5 text-xs font-mono">{FLAG_KEYS.UI_ROLLOUT_PERCENT}</code> 플래그는 새 UI를 볼 수 있는 사용자 비율을 제어합니다.
              각 사용자 ID는 해시를 통해 0~99 버킷에 배정됩니다.
              사용자의 버킷이 롤아웃 비율 미만이면 새 UI를 봅니다.
              이 방식은 일관된 배정을 보장합니다 — 같은 사용자는 비율이 변경될 때까지 항상 같은 경험을 받습니다.
              비율을 점진적으로 올려 안전하게 배포하세요 (10% → 25% → 50% → 100%).
            </p>
          </div>
        </div>
      </div>

      <TestGuide
        datadogSetup={['setup.sh 실행 시 자동 완료']}
        steps={[
          { location: 'app', action: '"10%" 버튼을 클릭합니다', expected: '롤아웃 10%로 변경' },
          { location: 'app', action: 'Rollout Configuration 바가 10%로 표시되는지 확인합니다', expected: '프로그레스 바 10%' },
          { location: 'app', action: '버킷 그리드에서 10개의 셀이 파란색으로 활성화되는지 확인합니다', expected: '10개 셀 활성' },
          { location: 'app', action: 'Sample User Buckets 테이블에서 버킷이 10 미만인 사용자만 "New UI"인지 확인합니다', expected: '일관된 배정' },
          { location: 'app', action: '"50%" 버튼을 클릭합니다', expected: '롤아웃 50%로 확대' },
          { location: 'app', action: '기존 "New UI" 사용자가 유지되고 추가 사용자가 포함되는지 확인합니다', expected: '기존 유지 + 추가' },
          { location: 'app', action: '"100%" 버튼을 클릭합니다', expected: '전체 롤아웃' },
          { location: 'app', action: '모든 사용자가 "New UI"로 전환되는지 확인합니다', expected: '100% New UI' },
        ]}
      />

      <FlagControl
        flagKey={FLAG_KEYS.UI_ROLLOUT_PERCENT}
        options={[
          { label: '0%', variantKey: 'pct-0' },
          { label: '10%', variantKey: 'pct-10' },
          { label: '50%', variantKey: 'pct-50' },
          { label: '100%', variantKey: 'pct-100' },
        ]}
        currentValue={rolloutPercent}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div>
          <div className="card mb-6">
            <h3 className="section-title">Rollout Configuration</h3>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-medium text-gray-700">Current Rollout</span>
              <span className="badge-blue text-base font-bold">{rolloutPercent}%</span>
            </div>
            <div className="w-full rounded-full bg-gray-200 h-4 mb-2">
              <div
                className="h-4 rounded-full bg-gradient-to-r from-primary-500 to-primary-600 transition-all duration-500"
                style={{ width: `${Math.min(rolloutPercent, 100)}%` }}
              />
            </div>
            <div className="flex justify-between text-xs text-gray-400">
              <span>0%</span>
              <span>25%</span>
              <span>50%</span>
              <span>75%</span>
              <span>100%</span>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <svg className="h-4 w-4 text-gray-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
              </svg>
              <span className="text-xs text-gray-500">Auto-refreshing every 3 seconds</span>
            </div>
          </div>

          <div className="card">
            <h3 className="section-title">Test User</h3>
            <div className="space-y-3">
              <div>
                <label htmlFor="user-id-input" className="block text-sm font-medium text-gray-700 mb-1">
                  User ID
                </label>
                <input
                  id="user-id-input"
                  type="text"
                  className="input-field"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  placeholder="Enter a user ID"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {sampleUsers.map((uid) => (
                  <button
                    key={uid}
                    type="button"
                    onClick={() => setUserId(uid)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      userId === uid
                        ? 'bg-primary-100 text-primary-700 ring-1 ring-primary-300'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {uid}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div>
          <div className="card mb-6">
            <h3 className="section-title">Bucket Visualization</h3>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">
                  User <span className="font-mono font-semibold text-gray-900">{userId}</span>
                </p>
                <p className="text-sm text-gray-600">
                  Hash bucket: <span className="font-mono font-bold text-primary-600">{userBucket}</span>
                </p>
              </div>
              <span className={inRollout ? 'badge-green' : 'badge-red'}>
                {inRollout ? 'IN ROLLOUT' : 'NOT IN ROLLOUT'}
              </span>
            </div>

            <div className="grid grid-cols-10 gap-1">
              {Array.from({ length: 100 }, (_, i) => {
                const isInRange = i < rolloutPercent;
                const isUserBucket = i === userBucket;
                let classes = 'h-6 rounded-sm text-[8px] flex items-center justify-center font-mono transition-colors ';
                if (isUserBucket) {
                  classes += isInRange
                    ? 'bg-green-500 text-white ring-2 ring-green-700'
                    : 'bg-red-400 text-white ring-2 ring-red-600';
                } else if (isInRange) {
                  classes += 'bg-primary-200 text-primary-700';
                } else {
                  classes += 'bg-gray-100 text-gray-400';
                }
                return (
                  <div key={i} className={classes}>
                    {isUserBucket ? i : ''}
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex items-center gap-4 text-xs text-gray-500">
              <div className="flex items-center gap-1">
                <div className="h-3 w-3 rounded-sm bg-primary-200" />
                <span>In rollout</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="h-3 w-3 rounded-sm bg-gray-100 border border-gray-200" />
                <span>Not in rollout</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="h-3 w-3 rounded-sm bg-green-500" />
                <span>Your bucket (in)</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="h-3 w-3 rounded-sm bg-red-400" />
                <span>Your bucket (out)</span>
              </div>
            </div>
          </div>

          <div className="card">
            <h3 className="section-title">UI Preview</h3>
            {inRollout ? (
              <div className="rounded-lg border-2 border-primary-300 bg-gradient-to-br from-primary-50 to-indigo-50 p-6">
                <div className="flex items-center gap-3 mb-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-100">
                    <svg className="h-5 w-5 text-primary-600" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
                    </svg>
                  </div>
                  <div>
                    <p className="font-bold text-primary-900">New UI Experience</p>
                    <p className="text-xs text-primary-600">Modern design with enhanced features</p>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="h-3 w-full rounded bg-primary-200" />
                  <div className="h-3 w-4/5 rounded bg-primary-150" />
                  <div className="h-3 w-3/5 rounded bg-primary-100" />
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  <div className="rounded-lg bg-white/80 p-3 text-center">
                    <p className="text-lg font-bold text-primary-700">128</p>
                    <p className="text-[10px] text-gray-500">Active</p>
                  </div>
                  <div className="rounded-lg bg-white/80 p-3 text-center">
                    <p className="text-lg font-bold text-green-600">98.5%</p>
                    <p className="text-[10px] text-gray-500">Uptime</p>
                  </div>
                  <div className="rounded-lg bg-white/80 p-3 text-center">
                    <p className="text-lg font-bold text-purple-600">42ms</p>
                    <p className="text-[10px] text-gray-500">Latency</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-gray-200 bg-gray-50 p-6">
                <div className="flex items-center gap-3 mb-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-200">
                    <svg className="h-5 w-5 text-gray-500" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />
                    </svg>
                  </div>
                  <div>
                    <p className="font-semibold text-gray-700">Classic UI</p>
                    <p className="text-xs text-gray-500">Standard interface</p>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="h-3 w-full rounded bg-gray-200" />
                  <div className="h-3 w-4/5 rounded bg-gray-200" />
                  <div className="h-3 w-3/5 rounded bg-gray-200" />
                </div>
                <div className="mt-4 text-center text-sm text-gray-400">
                  Standard dashboard view
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-6">
        <div className="card">
          <h3 className="section-title">Sample User Buckets</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100">
                  <th className="py-2 text-left font-medium text-gray-500">User ID</th>
                  <th className="py-2 text-left font-medium text-gray-500">Hash Bucket</th>
                  <th className="py-2 text-left font-medium text-gray-500">Status at {rolloutPercent}%</th>
                </tr>
              </thead>
              <tbody>
                {sampleUsers.map((uid) => {
                  const bucket = getBucket(uid);
                  const included = isInRollout(uid, rolloutPercent);
                  return (
                    <tr key={uid} className="border-b border-gray-50">
                      <td className="py-2 font-mono text-gray-900">{uid}</td>
                      <td className="py-2 font-mono text-primary-600">{bucket}</td>
                      <td className="py-2">
                        <span className={included ? 'badge-green' : 'badge-red'}>
                          {included ? 'New UI' : 'Classic UI'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
