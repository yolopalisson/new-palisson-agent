'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    setLoading(false);
    if (!res.ok) { setError('Incorrect password.'); return; }
    router.replace('/');
    router.refresh();
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-neutral-50 px-4">
      <form onSubmit={onSubmit} className="w-full max-w-sm bg-white p-8 rounded-xl shadow-sm border border-neutral-200" aria-labelledby="login-heading">
        <h1 id="login-heading" className="text-2xl font-semibold text-neutral-900 mb-1">Palisson Intelligence</h1>
        <p className="text-sm text-neutral-600 mb-6">Sign in to continue.</p>

        <label htmlFor="password" className="block text-sm font-medium text-neutral-800 mb-1">Password</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:border-transparent"
          aria-invalid={!!error}
          aria-describedby={error ? 'login-error' : undefined}
        />
        {error && <p id="login-error" role="alert" className="text-sm text-red-700 mt-2">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="mt-4 w-full py-2 px-4 bg-neutral-900 text-white rounded-lg font-medium hover:bg-neutral-800 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:ring-offset-2"
        >
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}