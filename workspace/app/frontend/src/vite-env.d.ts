/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_DD_APPLICATION_ID: string;
  readonly VITE_DD_CLIENT_TOKEN: string;
  readonly VITE_DD_SITE: string;
  readonly VITE_DD_ENV: string;
  readonly VITE_API_BASE_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
