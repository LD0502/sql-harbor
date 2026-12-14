/// <reference types="react" />
declare global {
  interface Window {
    sqlHarbor: import('../../preload/index').SqlHarborApi;
  }
}
export {};
