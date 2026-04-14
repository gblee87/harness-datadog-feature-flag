import { datadogRum } from '@datadog/browser-rum';
import { OpenFeature } from '@openfeature/web-sdk';
import type { EvaluationContext } from '@openfeature/web-sdk';
import { DatadogProvider } from '@datadog/openfeature-browser';
import type { UserContext } from './types';

let rumInitialized = false;
let featureFlagsInitialized = false;

export function initDatadog(): void {
  const applicationId = import.meta.env.VITE_DD_APPLICATION_ID as string | undefined;
  const clientToken = import.meta.env.VITE_DD_CLIENT_TOKEN as string | undefined;
  const site = (import.meta.env.VITE_DD_SITE as string | undefined) ?? 'datadoghq.com';

  if (!applicationId || !clientToken) {
    return;
  }

  datadogRum.init({
    applicationId,
    clientToken,
    site,
    service: 'ff-demo-frontend',
    env: 'demo',
    version: '1.0.0',
    sessionSampleRate: 100,
    sessionReplaySampleRate: 100,
    trackUserInteractions: true,
    trackResources: true,
    trackLongTasks: true,
    enableExperimentalFeatures: ['feature_flags'],
  });

  rumInitialized = true;
}

export function initFeatureFlags(context?: EvaluationContext): void {
  if (featureFlagsInitialized) {
    return;
  }

  const clientToken = import.meta.env.VITE_DD_CLIENT_TOKEN;
  if (!clientToken) {
    return;
  }

  const provider = new DatadogProvider({
    clientToken,
    site: import.meta.env.VITE_DD_SITE || 'datadoghq.com',
    applicationId: import.meta.env.VITE_DD_APPLICATION_ID,
    env: import.meta.env.VITE_DD_ENV || 'demo',
  });
  OpenFeature.setProvider(provider);

  // 매 페이지 로드 시 fresh fetch를 강제하기 위해 타임스탬프를 context에 포함
  // IndexedDB 캐시가 이전 세션의 stale 값을 반환하는 것을 방지
  const initContext = {
    ...context,
    _initTs: String(Date.now()),
  };
  OpenFeature.setContext(initContext);

  featureFlagsInitialized = true;
}

export function getBooleanFlag(key: string, defaultValue: boolean): boolean {
  try {
    const client = OpenFeature.getClient();
    const details = client.getBooleanDetails(key, defaultValue);
    return details.value;
  } catch {
    return defaultValue;
  }
}

export function getStringFlag(key: string, defaultValue: string): string {
  try {
    const client = OpenFeature.getClient();
    const details = client.getStringDetails(key, defaultValue);
    return details.value;
  } catch {
    return defaultValue;
  }
}

export function getNumberFlag(key: string, defaultValue: number): number {
  try {
    const client = OpenFeature.getClient();
    const details = client.getNumberDetails(key, defaultValue);
    return details.value;
  } catch {
    return defaultValue;
  }
}

export function setFeatureFlagContext(context: EvaluationContext): void {
  OpenFeature.setContext(context);
}

export function setRumUser(user: UserContext): void {
  if (!rumInitialized) {
    return;
  }

  datadogRum.setUser({
    id: user.id,
    plan: user.plan,
    region: user.region,
  });
}

export function trackAction(name: string, context?: Record<string, string | number | boolean>): void {
  if (!rumInitialized) {
    return;
  }

  datadogRum.addAction(name, context);
}

export function trackError(error: Error, context?: Record<string, string | number | boolean>): void {
  if (!rumInitialized) {
    return;
  }

  datadogRum.addError(error, context);
}

export interface SetupStatus {
  apiKeyConfigured: boolean;
  rumAppId: string;
  clientToken: string;
  site: string;
  env: string;
  rumInitialized: boolean;
  featureFlagsInitialized: boolean;
}

export function getSetupStatus(): SetupStatus {
  const appId = import.meta.env.VITE_DD_APPLICATION_ID ?? '';
  const token = import.meta.env.VITE_DD_CLIENT_TOKEN ?? '';

  return {
    apiKeyConfigured: !!appId && !!token,
    rumAppId: appId,
    clientToken: token ? `${token.substring(0, 10)}...` : '',
    site: import.meta.env.VITE_DD_SITE || 'datadoghq.com',
    env: import.meta.env.VITE_DD_ENV || 'demo',
    rumInitialized,
    featureFlagsInitialized,
  };
}
