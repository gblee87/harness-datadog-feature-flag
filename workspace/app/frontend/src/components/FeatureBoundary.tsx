import { useState, useEffect, useCallback, type ReactNode } from 'react';
import { getBooleanFlag } from '../datadog';

interface FeatureBoundaryProps {
  flag: string;
  enabled: ReactNode;
  disabled: ReactNode;
  pollInterval?: number;
}

export default function FeatureBoundary({
  flag,
  enabled,
  disabled,
  pollInterval = 3000,
}: FeatureBoundaryProps) {
  const [isEnabled, setIsEnabled] = useState<boolean>(false);

  const checkFlag = useCallback(() => {
    const value = getBooleanFlag(flag, false);
    setIsEnabled(value);
  }, [flag]);

  useEffect(() => {
    checkFlag();

    const interval = setInterval(checkFlag, pollInterval);
    return () => clearInterval(interval);
  }, [checkFlag, pollInterval]);

  return <>{isEnabled ? enabled : disabled}</>;
}
