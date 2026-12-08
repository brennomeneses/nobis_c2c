import { useCallback, useEffect, useState } from 'react';
import { loadServicePolicy, ServicePolicyResponse } from '../services/servicePolicy';

export function useServicePolicy() {
  const token = localStorage.getItem('authToken');
  const [data, setData] = useState<ServicePolicyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setData(null);
    setLoading(true);
    setError('');
    loadServicePolicy(token, controller.signal).then((response) => {
      if (active) setData(response);
    }).catch(() => {
      if (active) setError('Não foi possível consultar sua conta. Atualize a página ou entre novamente.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [token, revision]);

  return { data, loading, error, refresh };
}
