import type { ConfigContext, ExpoConfig } from 'expo/config';

type BuildEnvironment = Record<string, string | undefined>;

/** Android is the only native build target. Staging requires an approved Expo project and API. */
export function makeAppConfig(
  config: ExpoConfig,
  env: BuildEnvironment,
): ExpoConfig {
  if (env.EAS_BUILD_PLATFORM && env.EAS_BUILD_PLATFORM !== 'android')
    throw new Error('CampusHR native builds support Android only.');

  const androidConfig: ExpoConfig = { ...config, platforms: ['android'] };
  delete androidConfig.ios;

  const variant = env.APP_VARIANT;
  if (!variant || variant === 'local') {
    if (env.EAS_BUILD_PROFILE?.startsWith('staging'))
      throw new Error('APP_VARIANT=staging is required for staging builds.');
    return androidConfig;
  }
  if (variant !== 'staging') throw new Error('Unsupported APP_VARIANT.');
  function required(key: string) {
    const value = env[key]?.trim();
    if (!value) throw new Error(`${key} is required for staging builds.`);
    return value;
  }
  const owner = env.EXPO_ACCOUNT_OWNER?.trim() || config.owner;
  if (!owner)
    throw new Error('EXPO_ACCOUNT_OWNER is required for staging builds.');
  const projectId =
    env.EXPO_PUBLIC_EXPO_PROJECT_ID?.trim() || config.extra?.eas?.projectId;
  if (
    !projectId ||
    !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(projectId)
  )
    throw new Error(
      'EXPO_PUBLIC_EXPO_PROJECT_ID must be the approved project UUID.',
    );
  const api = new URL(required('EXPO_PUBLIC_API_URL'));
  if (
    api.protocol !== 'https:' ||
    api.username ||
    api.password ||
    api.search ||
    api.hash ||
    api.pathname !== '/api/v1' ||
    !api.hostname.includes('.') ||
    /^(?:\d{1,3}\.){3}\d{1,3}$/.test(api.hostname) ||
    api.hostname.includes(':') ||
    /(?:^|\.)(?:localhost|local|internal|test|invalid)$/.test(api.hostname)
  )
    throw new Error('EXPO_PUBLIC_API_URL must be a public HTTPS /api/v1 URL.');
  return {
    ...androidConfig,
    name: 'CampusHR Staging',
    owner,
    scheme: 'campushr-staging',
    android: {
      ...config.android,
      package: 'in.jcet.campushr',
    },
    // No OTA update channel is enabled for the first pilot.
    updates: { ...config.updates, enabled: false },
    extra: {
      ...config.extra,
      appVariant: 'staging',
      eas: { ...config.extra?.eas, projectId },
    },
  };
}

export default ({ config }: ConfigContext): ExpoConfig => {
  if (!config.name || !config.slug)
    throw new Error('app.json must define the CampusHR name and slug.');
  return makeAppConfig(
    { ...config, name: config.name, slug: config.slug },
    process.env,
  );
};
