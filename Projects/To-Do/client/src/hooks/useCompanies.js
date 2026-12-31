import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';

// Fired after a company is added, so every mounted list reloads
export const COMPANIES_CHANGED = 'companies:changed';

export function useCompanies() {
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = () => api.companies.list()
      .then(setCompanies)
      .catch(console.error)
      .finally(() => setLoading(false));
    load();
    window.addEventListener(COMPANIES_CHANGED, load);
    return () => window.removeEventListener(COMPANIES_CHANGED, load);
  }, []);

  return { companies, loading };
}
