import { useState } from 'react';
import { updateFlag } from '../utils/flag-api';

interface FlagOption {
  label: string;
  variantKey: string;
  danger?: boolean;
}

interface FlagControlProps {
  flagKey: string;
  options: FlagOption[];
  currentValue: boolean | string | number | undefined;
}

function resolveActiveVariant(currentValue: boolean | string | number | undefined): string | null {
  if (typeof currentValue === 'boolean') {
    return currentValue ? 'enabled' : 'disabled';
  }
  if (typeof currentValue === 'number') {
    const pctMap: Record<number, string> = {
      0: 'pct-0',
      10: 'pct-10',
      50: 'pct-50',
      100: 'pct-100',
    };
    return pctMap[currentValue] ?? null;
  }
  if (typeof currentValue === 'string') {
    return currentValue;
  }
  return null;
}

export default function FlagControl({ flagKey, options, currentValue }: FlagControlProps) {
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const activeVariant = resolveActiveVariant(currentValue);

  const handleClick = async (variantKey: string) => {
    setLoading(true);
    setFeedback(null);
    try {
      const result = await updateFlag(flagKey, variantKey);
      if (result.error) {
        setFeedback(`오류: ${result.error}`);
      } else {
        setFeedback('변경 완료 - 3초 내 반영됩니다');
      }
    } catch {
      setFeedback('네트워크 오류가 발생했습니다');
    } finally {
      setLoading(false);
      setTimeout(() => setFeedback(null), 3000);
    }
  };

  return (
    <div className="card mb-6">
      <div className="flex items-center justify-between mb-3">
        <h3 className="section-title mb-0">플래그 제어</h3>
        <div className="flex items-center gap-2">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              activeVariant === 'enabled' || activeVariant === 'pct-100'
                ? 'bg-green-500'
                : activeVariant === 'disabled' || activeVariant === 'pct-0'
                  ? 'bg-red-500'
                  : 'bg-yellow-500'
            }`}
          />
          <span className="text-xs text-gray-500 font-mono">{flagKey}</span>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const isActive = !option.danger && activeVariant === option.variantKey;
          const dangerStyle = option.danger
            ? 'bg-red-600 text-white hover:bg-red-700 ring-1 ring-red-300'
            : isActive
              ? 'bg-primary-600 text-white'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200';
          return (
            <button
              key={option.label}
              type="button"
              disabled={loading}
              onClick={() => handleClick(option.variantKey)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${dangerStyle} ${loading ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              {option.label}
            </button>
          );
        })}
        {loading && (
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <span>변경 중...</span>
          </div>
        )}
      </div>

      {feedback && (
        <div className="mt-2 text-sm text-green-600 font-medium">
          {feedback}
        </div>
      )}
    </div>
  );
}
