
// API Service for making HTTP requests
export interface ApiRequestOptions {
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export { httpRequest as apiRequest } from "./http";
