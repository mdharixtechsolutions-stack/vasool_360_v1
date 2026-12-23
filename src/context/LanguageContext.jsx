import React, { createContext, useContext } from 'react';

const LanguageContext = createContext(null);

export function LanguageProvider({ value, children }) {
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside AppProvider');
  return ctx;
}
