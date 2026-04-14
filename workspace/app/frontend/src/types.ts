export interface UserContext {
  id: string;
  plan: 'vip' | 'free';
  region: string;
}

export interface PaymentRequest {
  userId: string;
  amount: number;
  useV2: boolean;
}

export interface PaymentResponse {
  status: string;
  processor: string;
  transactionId: string;
}

export interface FlagStatus {
  key: string;
  value: boolean | string | number | undefined;
  type: 'boolean' | 'string' | 'number';
}
