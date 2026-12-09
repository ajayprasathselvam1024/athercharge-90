export type AtherProviderErrorCode =
  | 'AUTH_EXPIRED'
  | 'NETWORK_TIMEOUT'
  | 'RATE_LIMITED'
  | 'SCOOTER_DISCONNECTED'
  | 'COMMAND_REJECTED'
  | 'API_UNAVAILABLE'
  | 'NOT_CONFIGURED';

export class AtherProviderError extends Error {
  constructor(
    public readonly code: AtherProviderErrorCode,
    message: string,
    public readonly retryable: boolean = false,
  ) {
    super(message);
    this.name = 'AtherProviderError';
  }
}
