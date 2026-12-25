'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { apiService } from '@/game/services/api.service';
import { subscribeTabEvents } from '@/game/utils/tabSync';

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
      const token = localStorage.getItem('monopoly_jwt');
      if (!token) {
        router.replace('/auth');
        return;
      }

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

        // Xác thực nền với server phòng trường hợp tab khác vừa đổi phòng hoặc phòng cũ đã bị xóa
        const activeRoom = await apiService.getActiveRoom();
        if (cancelled) return;
        if (
          activeRoom?.sessionId &&
          activeRoom?.playerId &&
          activeRoom.sessionId !== cached.sessionId
        ) {
          const nextRoom: GameSession = {
            sessionId: activeRoom.sessionId,
            playerId: activeRoom.playerId,
            role: activeRoom.role || 'PLAYER',
          };
          const nextSerialized = JSON.stringify(nextRoom);
          sessionStorage.setItem('monopoly_session', nextSerialized);
          localStorage.setItem('monopoly_active_session', nextSerialized);
          setSession(nextRoom);
        }
        return;
      }

      // Nếu mở tab mới trực tiếp vào /game mà chưa có storage, hỏi server phòng đang hoạt động
      const activeRoom = await apiService.getActiveRoom();
      if (cancelled) return;
      if (activeRoom?.sessionId && activeRoom?.playerId) {
        const nextRoom: GameSession = {
          sessionId: activeRoom.sessionId,
          playerId: activeRoom.playerId,
          role: activeRoom.role || 'PLAYER',
        };
        const serialized = JSON.stringify(nextRoom);
        sessionStorage.setItem('monopoly_session', serialized);
        localStorage.setItem('monopoly_active_session', serialized);
        setSession(nextRoom);
      } else {
        router.replace('/lobby');
      }
    };

    void resolveSession();

    return () => {
      cancelled = true;
    };
  }, [router]);

  // Đồng bộ thời gian thực giữa các tab cùng trình duyệt (BroadcastChannel + storage)
  useEffect(() => {
    return subscribeTabEvents((event) => {
      if (event.type === 'AUTH_LOGOUT') {
        sessionStorage.removeItem('monopoly_session');
        router.replace('/auth');
        return;
      }

      if (event.type === 'ROOM_LEFT') {
        if (!event.sessionId || !session || event.sessionId === session.sessionId) {
          sessionStorage.removeItem('monopoly_session');
          router.replace('/lobby');
        }
        return;
      }

      if (event.type === 'ROOM_JOINED') {
        const nextRoom: GameSession = {
          sessionId: event.sessionId,
          playerId: event.playerId,
          role: event.role || 'PLAYER',
        };
        const serialized = JSON.stringify(nextRoom);
        sessionStorage.setItem('monopoly_session', serialized);
        if (!session) {
          setSession(nextRoom);
        } else if (event.sessionId !== session.sessionId) {
          window.location.reload();
        }
      }
    });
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
        key={`${session.sessionId}:${session.playerId}`}
        sessionId={session.sessionId}
        playerId={session.playerId}
        role={session.role}
      />
    </main>
  );
}
