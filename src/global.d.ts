import type { NexLiteApi } from '../electron/preload';

declare global {
  interface Window {
    nexLite: NexLiteApi;
  }
}

export {};

declare module '*.png' {
  const src: string;
  export default src;
}
