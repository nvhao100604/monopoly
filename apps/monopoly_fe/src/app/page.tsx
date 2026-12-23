'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Root page: redirect dựa vào JWT trong localStorage.
 * - Có JWT → /lobby
 * - Không có JWT → /auth
 */
export default function RootPage() {
  const router = useRouter();

  useEffect(() => {
    const token = localStorage.getItem('monopoly_jwt');
    router.replace(token ? '/lobby' : '/auth');
  }, [router]);

  return (
    <div className="flex items-center justify-center min-h-screen bg-slate-900">
      <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );
}
