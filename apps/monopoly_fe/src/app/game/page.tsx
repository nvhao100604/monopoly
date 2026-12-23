'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';

const PhaserGameNoSSR = dynamic(() => import('@/components/game/PhaserGame'), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center h-dvh w-screen overflow-hidden bg-slate-900 text-white font-bold">
      Loading Engine...
    </div>
  ),
});

interface GameSession {
  sessionId: string;
  playerId: string;
  role: string;
}

export default function GamePage() {
  const router = useRouter();
  const [session, setSession] = useState<GameSession | null>(null);

  useEffect(() => {
    // Đọc session info được truyền từ /lobby qua sessionStorage
    const raw = sessionStorage.getItem('monopoly_session');
    if (!raw) {
      // Không có session → về lobby
      router.replace('/lobby');
      return;
    }
    try {
      setSession(JSON.parse(raw));
    } catch {
      router.replace('/lobby');
    }
  }, [router]);

  if (!session) {
    return (
      <div className="flex items-center justify-center h-dvh w-screen overflow-hidden bg-slate-900">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <main className="h-dvh w-screen overflow-hidden">
      <PhaserGameNoSSR
        sessionId={session.sessionId}
        playerId={session.playerId}
        role={session.role}
      />
    </main>
  );
}
