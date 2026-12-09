export interface AppConfig {
  nodeEnv: string;
  port: number;
  apiPrefix: string;
  databaseUrl: string;
  jwt: {
    accessSecret: string;
    refreshSecret: string;
    accessExpiresIn: string;
    refreshExpiresIn: string;
  };
  ather: {
    providerMode: 'mock' | 'experimental_cerberus';
    enableRealCutoff: boolean;
    requestTimeoutMs: number;
    staleReadingThresholdSec: number;
    credentialEncryptionKey: string;
  };
  monitoring: {
    pollIntervalSec: number;
    maxRetries: number;
    retryBackoffMs: number;
    defaultChargeLimitPercent: number;
  };
  throttle: {
    ttlSec: number;
    limit: number;
  };
  apns: {
    enabled: boolean;
    production: boolean;
    keyId: string;
    teamId: string;
    bundleId: string;
    privateKeyPath: string;
  };
  ntfy: {
    enabled: boolean;
    serverUrl: string;
    topic: string;
  };
  telegram: {
    enabled: boolean;
    botToken: string;
    chatId: string;
  };
}

export default (): AppConfig => {
  const providerModeRaw = process.env.ATHER_PROVIDER_MODE || 'mock';
  const providerMode =
    providerModeRaw === 'experimental_cerberus' ? 'experimental_cerberus' : 'mock';

  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: parseInt(process.env.PORT || '3000', 10),
    apiPrefix: process.env.API_PREFIX || 'api',
    databaseUrl:
      process.env.DATABASE_URL ||
      'mysql://athercharge:dev_db_password_change_me@localhost:3306/athercharge90',
    jwt: {
      accessSecret:
        process.env.JWT_ACCESS_SECRET || 'dev_only_jwt_access_secret_change_in_prod_32c',
      refreshSecret:
        process.env.JWT_REFRESH_SECRET || 'dev_only_jwt_refresh_secret_change_in_prod_32c',
      accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
      refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
    },
    ather: {
      providerMode,
      enableRealCutoff: process.env.ATHER_ENABLE_REAL_CUTOFF === 'true',
      requestTimeoutMs: parseInt(process.env.ATHER_REQUEST_TIMEOUT_MS || '15000', 10),
      staleReadingThresholdSec: parseInt(
        process.env.ATHER_STALE_READING_THRESHOLD_SEC || '180',
        10,
      ),
      credentialEncryptionKey:
        process.env.CREDENTIAL_ENCRYPTION_KEY ||
        process.env.JWT_ACCESS_SECRET ||
        'dev_only_aes_key_material_change_in_prod',
    },
    monitoring: {
      pollIntervalSec: parseInt(process.env.MONITORING_POLL_INTERVAL_SEC || '30', 10),
      maxRetries: parseInt(process.env.MONITORING_MAX_RETRIES || '3', 10),
      retryBackoffMs: parseInt(process.env.MONITORING_RETRY_BACKOFF_MS || '2000', 10),
      defaultChargeLimitPercent: parseInt(
        process.env.DEFAULT_CHARGE_LIMIT_PERCENT || '90',
        10,
      ),
    },
    throttle: {
      ttlSec: parseInt(process.env.THROTTLE_TTL_SEC || '60', 10),
      limit: parseInt(process.env.THROTTLE_LIMIT || '60', 10),
    },
    apns: {
      enabled: process.env.APNS_ENABLED === 'true',
      production: process.env.APNS_PRODUCTION === 'true',
      keyId: process.env.APNS_KEY_ID || '',
      teamId: process.env.APNS_TEAM_ID || '',
      bundleId: process.env.APNS_BUNDLE_ID || 'com.athercharge90.ios',
      privateKeyPath: process.env.APNS_PRIVATE_KEY_PATH || '',
    },
    ntfy: {
      enabled: process.env.NTFY_ENABLED === 'true',
      serverUrl: (process.env.NTFY_SERVER_URL || 'https://ntfy.sh').replace(/\/+$/, ''),
      topic: process.env.NTFY_TOPIC || '',
    },
    telegram: {
      enabled: process.env.TELEGRAM_ENABLED === 'true',
      botToken: process.env.TELEGRAM_BOT_TOKEN || '',
      chatId: process.env.TELEGRAM_CHAT_ID || '',
    },
  };
};
