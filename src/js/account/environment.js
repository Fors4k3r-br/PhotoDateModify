// Somente o workflow Android Free pode selecionar o ambiente de demonstração.
export const demo = import.meta.env?.VITE_DEMO_REWARDS === 'true' &&
  import.meta.env?.VITE_APP_EDITION === 'free' && import.meta.env?.VITE_ADMOB_NATIVE_PLUGIN === 'true' &&
  import.meta.env?.VITE_ADMOB_REWARDED_UNIT_ID === 'ca-app-pub-3940256099942544/5224354917';
export const accountStore = demo ? 'photokairos-account-demo' : 'photokairos-account';
