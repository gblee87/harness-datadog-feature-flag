import { OpenFeature } from '@openfeature/web-sdk';

interface FlagUpdateResponse {
  data?: Record<string, unknown>;
  error?: string;
  status?: string;
}

export async function updateFlag(key: string, variantKey: string): Promise<FlagUpdateResponse> {
  const response = await fetch(`/api/v1/flags/${key}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ variant_key: variantKey }),
  });
  const result: FlagUpdateResponse = await response.json();

  // SDK가 precompute-assignments를 다시 호출하도록 context 갱신
  if (result.status === 'ok') {
    try {
      const current = OpenFeature.getContext();
      await OpenFeature.setContext({
        ...current,
        _refreshTs: String(Date.now()),
      });
    } catch {
      // context 갱신 실패 시 무시 (flag 변경 자체는 성공)
    }
  }

  return result;
}

export async function resetFlag(key: string): Promise<FlagUpdateResponse> {
  const response = await fetch(`/api/v1/flags/${key}/reset`, {
    method: 'POST',
  });
  const result: FlagUpdateResponse = await response.json();

  if (result.status === 'ok') {
    try {
      const current = OpenFeature.getContext();
      await OpenFeature.setContext({
        ...current,
        _refreshTs: String(Date.now()),
      });
    } catch {
      // ignore
    }
  }

  return result;
}
