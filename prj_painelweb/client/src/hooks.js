import { useState, useEffect } from 'react';

/**
 * Executa uma função assíncrona sempre que `deps` mudar.
 * Retorna { data, loading, error }.
 */
export function useAsync(fn, deps, initial = null) {
  const [state, setState] = useState({ data: initial, loading: true, error: null });

  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    fn().then(
      (data) => alive && setState({ data, loading: false, error: null }),
      (error) => alive && setState({ data: initial, loading: false, error })
    );
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return state;
}
