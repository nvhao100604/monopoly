'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { apiService } from '@/game/services/api.service';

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

function parseSession(raw: string | null): GameSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.sessionId && parsed?.playerId) {
      return {
        sessionId: parsed.sessionId,
        playerId: parsed.playerId,
        role: parsed.role || 'PLAYER',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export default function GamePage() {
  const router = useRouter();
  const [session, setSession] = useState<GameSession | null>(null);

  useEffect(() => {
    let cancelled = false;

    const resolveSession = async () => {
      const localActive = parseSession(
        localStorage.getItem('monopoly_active_session'),
      );
      const tabSession = parseSession(
        sessionStorage.getItem('monopoly_session'),
      );
      const cached = localActive || tabSession;

      if (cached) {
        const serialized = JSON.stringify(cached);
        sessionStorage.setItem('monopoly_session', serialized);
        localStorage.setItem('monopoly_active_session', serialized);
        if (!cancelled) setSession(cached);
        return;
      }

      // Nếu mở tab mới trực tiếp vào /game mà chưa có storage, hỏi server phòng đang hoạt động
      const token = localStorage.getItem('monopoly_jwt');
      if (!token) {
        router.replace('/auth');
        return;
      }

      const activeRoom = await apiService.getActiveRoom();
      if (cancelled) return;
      if (activeRoom?.sessionId && activeRoom?.playerId) {
        const serialized = JSON.stringify(activeRoom);
        sessionStorage.setItem('monopoly_session', serialized);
        localStorage.setItem('monopoly_active_session', serialized);
        setSession(activeRoom);
      } else {
        router.replace('/lobby');
      }
    };

    void resolveSession();

    return () => {
      cancelled = true;
    };
  }, [router]);

  // Đồng bộ khi người chơi rời phòng hoặc chuyển sang phòng khác ở tab khác
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key !== 'monopoly_active_session') return;
      if (!e.newValue) {
        sessionStorage.removeItem('monopoly_session');
        router.replace('/lobby');
        return;
      }
      const next = parseSession(e.newValue);
      if (next && session && next.sessionId !== session.sessionId) {
        sessionStorage.setItem('monopoly_session', JSON.stringify(next));
        window.location.reload();
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [router, session]);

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
