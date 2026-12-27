// Standalone action surface. In the Muse build this was a typed RPC
// client POSTing to server actions; standalone, the same calls run
// locally (localStorage save + IndexedDB custom art, Supabase sync
// on top). Call sites are unchanged.

import { localApi } from "./local-api";

export const api = localApi;

export type ApiResponse<T, K extends keyof T> = T[K] extends (...args: never[]) => unknown ? Awaited<ReturnType<T[K]>> : never;
export type ApiRequest<T, K extends keyof T> = T[K] extends (...args: never[]) => unknown ? Parameters<T[K]>[0] : never;
