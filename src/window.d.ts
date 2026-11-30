/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional CDN origin for built media, e.g. https://cdn.example.com/projects */
  readonly VITE_MEDIA_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
