'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import * as Phaser from 'phaser';
import { gameConfig } from '@/game/config';
import { socketService } from '@/game/services/socket.service';
import PlayerScoreboard from './PlayerScoreboard';
import { AuctionModal } from './AuctionModal';
import { GameOverModal } from './GameOverModal';
import { VoteEndGameModal } from './VoteEndGameModal';
import { Dice3DModal } from './Dice3DModal';
import { Board3DPiecesLayer } from './Board3DPiecesLayer';
import {
  Dices,
  Briefcase,
  Lock,
  Home,
  Hotel,
  RotateCcw,
  Trash2,
  Siren,
  Zap,
  Sparkles,
  Gift,
  ShieldAlert,
  Coins,
  Train,
  Building2,
  ShoppingCart,
  Flag,
  LogOut,
  RotateCw,
  Compass,
  Eye,
  Flame,
  Check,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
  ZoomIn,
  ZoomOut,
  Wrench,
  Clock,
} from 'lucide-react';

export default function PhaserGame({ sessionId, playerId, role = 'PLAYER' }: { sessionId: string; playerId: string, role?: string }) {
  const isSpectator = role === 'SPECTATOR';
  const gameRef = useRef<any>(null);
  const [isReady, setIsReady] = useState(false);
  const [boardData, setBoardData] = useState<any[]>([]);
  const boardDataRef = useRef<any[]>([]);
  useEffect(() => { boardDataRef.current = boardData; }, [boardData]);
  const [myProperties, setMyProperties] = useState<any[]>([]);
  const [isRolling, setIsRolling] = useState(false);
  const [players, setPlayers] = useState<any[]>([]);
  const [currentTurnId, setCurrentTurnId] = useState<string | null>(null);

  const [pendingNextTurnId, setPendingNextTurnId] = useState<string | null>(null);

  const [currentLandedCell, setCurrentLandedCell] = useState<any>(null);
  const [currentPropertyOwnerId, setCurrentPropertyOwnerId] = useState<string | null>(null);
  const [currentPropertyDetails, setCurrentPropertyDetails] = useState<any>(null);
  const [showPropertyDetails, setShowPropertyDetails] = useState(false);

  const [rentToast, setRentToast] = useState<{ amount: number } | null>(null);
  const [rentPaidThisTurn, setRentPaidThisTurn] = useState<number>(0);
  const [passGoToast, setPassGoToast] = useState<boolean>(false);
  const [waitingForAction, setWaitingForAction] = useState(false);

  // Ref lưu data từ PLAYER_MOVED để xử lý khi animation xong
  const pendingMoveDataRef = useRef<any>(null);

  // New state for Task 10
  const [activeCard, setActiveCard] = useState<any>(null);
  const [showJailOptions, setShowJailOptions] = useState(false);

  const [utilityRollPending, setUtilityRollPending] = useState<{ multiplier: number; position: number } | null>(null);
  const [utilityRollResult, setUtilityRollResult] = useState<{ dice1: number; dice2: number; total: number; amount: number } | null>(null);

  const [isAuctionModalOpen, setIsAuctionModalOpen] = useState(false);
  const [auctionData, setAuctionData] = useState<any>(null);

  const [isGameOver, setIsGameOver] = useState(false);
  const [rankingData, setRankingData] = useState<any[]>([]);
  const [voteEndData, setVoteEndData] = useState<{ isOpen: boolean; votes: string[]; threshold: number; proposerId: string } | null>(null);

  const [dice3DData, setDice3DData] = useState<{ isOpen: boolean; dice1: number; dice2: number; moveData: any } | null>(null);
  const dice3DDataRef = useRef<{ isOpen: boolean; dice1: number; dice2: number; moveData: any } | null>(null);
  useEffect(() => { dice3DDataRef.current = dice3DData; }, [dice3DData]);

  // 3D Orbit, Rotation & Responsive Scale state
  const [rotX, setRotX] = useState<number>(46); // góc nhìn 3D chính diện rõ chữ
  const [rotZ, setRotZ] = useState<number>(0);
  const [boardScale, setBoardScale] = useState<number>(0.82);
  const [isDraggingBoard, setIsDraggingBoard] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; startX: number; startZ: number }>({
    x: 0,
    y: 0,
    startX: 46,
    startZ: 0,
  });

  useEffect(() => {
    const updateScale = () => {
      const availW = Math.max(320, window.innerWidth - 620);
      const availH = Math.max(280, window.innerHeight - 125);
      const nextScale = Math.min(0.92, Math.max(0.42, Math.min(availW / 832, availH / 832)));
      setBoardScale(nextScale);
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [showDevTools, setShowDevTools] = useState<boolean>(false);
  const [isInventoryOpen, setIsInventoryOpen] = useState<boolean>(true);
  const [offlineNowTick, setOfflineNowTick] = useState<number>(() => Date.now());
  const sceneRef = useRef<HTMLDivElement | null>(null);

  const clampZoom = (val: number) => Math.min(1.8, Math.max(0.65, Number(val.toFixed(2))));

  useEffect(() => {
    const el = sceneRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      setZoomLevel((prev) => clampZoom(prev + delta));
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  const handleBoardMouseDown = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'BUTTON' || target.closest('button') || target.closest('input')) return;
    setIsDraggingBoard(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startX: rotX,
      startZ: rotZ,
    };
  };

  const handleBoardMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingBoard) return;
    const deltaX = e.clientX - dragStartRef.current.x;
    const deltaY = e.clientY - dragStartRef.current.y;

    const newRotZ = dragStartRef.current.startZ + deltaX * 0.45;
    const newRotX = Math.max(0, Math.min(72, dragStartRef.current.startX - deltaY * 0.35));

    setRotZ(newRotZ);
    setRotX(newRotX);
  };

  const handleBoardMouseUp = () => {
    setIsDraggingBoard(false);
  };

  const [actionToasts, setActionToasts] = useState<Array<{ id: string, message: string, type: 'info' | 'success' | 'warning' | 'error' }>>([]);
  const showActionToast = (message: string, type: 'info' | 'success' | 'warning' | 'error' = 'info') => {
    const id = Date.now().toString() + Math.random().toString();
    setActionToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setActionToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  };

  const testSessionId = sessionId;
  const currentPlayerId = playerId;

  const playersRef = useRef(players);
  useEffect(() => { playersRef.current = players; }, [players]);

  const commitTurn = useCallback(
    (nextId?: string | null) => {
      const next = nextId ?? pendingNextTurnId;

      setCurrentLandedCell(null);
      setCurrentPropertyOwnerId(null);
      setCurrentPropertyDetails(null);
      setRentPaidThisTurn(0);
      setWaitingForAction(false);
      setActiveCard(null);
      setShowJailOptions(false);
      setUtilityRollPending(null);
      setUtilityRollResult(null);

      if (next) {
        socketService.endTurn(testSessionId, next);
        setPendingNextTurnId(null);
      }
    },
    [pendingNextTurnId, testSessionId],
  );

  const handleDice3DComplete = useCallback(() => {
    const activeDice = dice3DDataRef.current ?? dice3DData;
    if (!activeDice) return;
    const data = activeDice.moveData;
    dice3DDataRef.current = null;
    setDice3DData(null);

    if (data.forceStayInJail) {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      showActionToast(`${playerName} không đổ ra đôi. Ở lại tù!`, 'error');
    } else {
      let total = 0;
      if (data.diceResult && data.diceResult.dice1 !== undefined) {
        total = data.diceResult.dice1 + data.diceResult.dice2;
      } else if (Array.isArray(data.diceResult)) {
        total = data.diceResult[0] + data.diceResult[1];
      }
      if (total > 0) {
        const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
        showActionToast(`${playerName} đổ được ${total} - Di chuyển ${total} bước`, 'info');
      }
    }

    setPlayers(prev => prev.map(p =>
      p.id === data.playerId ? {
        ...p,
        position: data.newPosition,
        balance: data.balance,
        jailTurns: data.jailTurns,
        ...(data.getOutOfJailFreeCards !== undefined ? { getOutOfJailFreeCards: data.getOutOfJailFreeCards } : {}),
      } : p
    ));

    window.dispatchEvent(new CustomEvent('startPlayerMove', { detail: data }));

    if (data.passedGo) {
      setPassGoToast(true);
      setTimeout(() => setPassGoToast(false), 3000);
    }
  }, [dice3DData]);

  useEffect(() => {
    if (!gameRef.current) {
      const game = new Phaser.Game(gameConfig);
      game.registry.set('sessionId', testSessionId);
      game.registry.set('playerId', currentPlayerId);
      gameRef.current = game;
      setIsReady(true);
    }
    return () => {
      if (gameRef.current) {
        gameRef.current.destroy(true);
        gameRef.current = null;
      }
    };
  }, [testSessionId, currentPlayerId]);

  useEffect(() => {
    if (typeof window === 'undefined') return; // chỉ chạy phía client

    const loadData = (retries = 3, delay = 1000) => {
      import('@/game/services/api.service').then(({ apiService }) => {
        const retry = (fn: () => Promise<any>, fallback?: () => void) =>
          fn().catch(() => {
            if (retries > 0) setTimeout(() => loadData(retries - 1, delay * 1.5), delay);
            else fallback?.();
          });

        retry(() => apiService.getBoardData().then(data => setBoardData(data)));

        retry(() => apiService.getGameState(testSessionId).then(data => {
          setPlayers(data.players || []);
          const turnId = data.boardState?.currentTurnId || null;
          setCurrentTurnId(turnId);

          // Phục hồi popup Vote Nghỉ Game
          if (data.boardState && data.boardState.endGameVotes && data.boardState.endGameVotes.length > 0) {
            const activePlayers = (data.players || []).filter((p: any) => p.role === 'PLAYER' && !p.isBankrupt).length;
            const threshold = Math.ceil(activePlayers * 0.75);
            const proposer = (data.players || []).find((p: any) => p.id === data.boardState.endGameVotes[0])?.user?.username || 'Ai đó';
            setVoteEndData({
              isOpen: true,
              votes: data.boardState.endGameVotes,
              threshold,
              proposerId: proposer
            });
          }

          // Phục hồi GAME_OVER
          if (data.boardState && data.boardState.state === 'GAME_OVER' && data.matchHistory) {
            try {
              const ranking = JSON.parse(data.matchHistory.ranking);
              setRankingData(ranking);
              setIsGameOver(true);
            } catch (e) {
              console.error('Failed to parse ranking data on F5', e);
            }
          }

          // Phục hồi popup dựa trên boardState.state
          if (data.boardState && data.boardState.state !== 'WAITING_ROLL' && data.boardState.state !== 'GAME_OVER') {
            if (data.boardState.pendingActionData) {
              try {
                const actionData = JSON.parse(data.boardState.pendingActionData);
                setPendingNextTurnId(actionData.nextTurnId || null);

                if (data.boardState.state === 'WAITING_AUCTION') {
                  setAuctionData(actionData);
                  setIsAuctionModalOpen(true);
                  setWaitingForAction(true); // Để ẩn nút lắc xúc xắc
                } else if (turnId === currentPlayerId) {
                  setWaitingForAction(true);
                  apiService.getBoardData().then(bData => {
                    if (actionData.type === 'BUY_PROPERTY') {
                      const cell = bData.find((c: any) => c.position === actionData.position);
                      setCurrentLandedCell(cell);
                      setCurrentPropertyOwnerId(null);
                    } else if (actionData.type === 'PAY_RENT') {
                      const cell = bData.find((c: any) => c.position === actionData.position);
                      setCurrentLandedCell(cell);
                      setCurrentPropertyOwnerId(actionData.ownerId);
                      setRentPaidThisTurn(actionData.amount);
                    } else if (actionData.type === 'CARD') {
                      setActiveCard(actionData.card);
                    } else if (actionData.type === 'UTILITY_ROLL') {
                      setUtilityRollPending({
                        multiplier: actionData.multiplier,
                        position: actionData.position,
                      });
                      setCurrentPropertyOwnerId(actionData.ownerId);
                    }
                  });
                }
              } catch (e) {
                console.error("Lỗi parse pendingActionData", e);
              }
            }
          } else {
             // Logic trong tù
             const active = data.players.find((p: any) => p.id === turnId);
             if (active && active.jailTurns > 0) {
               setShowJailOptions(true);
               setWaitingForAction(true);
             }
          }
        }));

        retry(() => apiService.getMyProperties(testSessionId, currentPlayerId)
          .then(props => setMyProperties(props)));
      });
    };

    socketService.connect();
    socketService.joinRoom(testSessionId, currentPlayerId);
    loadData();

    return () => {
      socketService.disconnect();
    };
  }, [testSessionId, currentPlayerId]);

  useEffect(() => {
    const handlePlayerMoved = (data: any) => {
      // Nếu Dice3DModal của lượt trước vẫn đang mở, chốt ngay để tránh bắn muộn kéo quân cờ về ô cũ
      if (dice3DDataRef.current?.isOpen) {
        const staleData = dice3DDataRef.current.moveData;
        dice3DDataRef.current = null;
        setDice3DData(null);
        window.dispatchEvent(
          new CustomEvent('startPlayerMove', {
            detail: { ...staleData, skipAnimation: true, skipDoneEvent: true },
          }),
        );
      }

      // Luôn cập nhật position, balance, jailTurns, rollCount mới nhất vào players ngay lập tức (không phụ thuộc animation/pendingMoveDataRef)
      setPlayers(prev => prev.map(p =>
        p.id === data.playerId ? {
          ...p,
          position: data.newPosition,
          balance: data.balance,
          jailTurns: data.jailTurns,
          ...(data.rollCount !== undefined ? { rollCount: data.rollCount } : {}),
          ...(data.getOutOfJailFreeCards !== undefined ? { getOutOfJailFreeCards: data.getOutOfJailFreeCards } : {}),
        } : p
      ));

      // Lưu data vào ref — sẽ xử lý modal ô đất khi animation xong
      pendingMoveDataRef.current = data;

      // Tab đang ở nền: bỏ qua Dice3DModal và animation nhảy từng ô, đồng bộ thẳng vị trí cuối
      if (typeof document !== 'undefined' && document.hidden) {
        setIsRolling(false);
        dice3DDataRef.current = null;
        setDice3DData(null);
        window.dispatchEvent(
          new CustomEvent('startPlayerMove', { detail: { ...data, skipAnimation: true } }),
        );
        return;
      }

      // Nếu là di chuyển do thẻ bài hoặc không có xúc xắc thì không chạy animation xúc xắc
      if (data.isCardEffect || (!data.diceResult && !data.forceStayInJail)) {
        window.dispatchEvent(new CustomEvent('startPlayerMove', { detail: data }));
        if (data.passedGo) {
          setPassGoToast(true);
          setTimeout(() => setPassGoToast(false), 3000);
        }
        return;
      }

      let d1 = 1, d2 = 1;
      if (data.diceResult && data.diceResult.dice1 !== undefined) {
        d1 = data.diceResult.dice1;
        d2 = data.diceResult.dice2;
      } else if (Array.isArray(data.diceResult)) {
        d1 = data.diceResult[0] || 1;
        d2 = data.diceResult[1] || 1;
      }

      setIsRolling(false);
      const nextDice = {
        isOpen: true,
        dice1: d1,
        dice2: d2,
        moveData: data,
      };
      dice3DDataRef.current = nextDice;
      setDice3DData(nextDice);
    };

    const handlePropertyBought = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      const cellName = boardDataRef.current.find(c => c.position === data.position)?.name || 'Khu Đất';
      if (data.playerId !== currentPlayerId) showActionToast(`${playerName} vừa mua ${cellName}!`, 'success');

      setPlayers(prev => prev.map(p =>
        p.id === data.playerId ? {
          ...p,
          balance: data.newBalance,
          properties: [...(p.properties || []), { position: data.position, houses: 0, hotels: 0, isMortgaged: false }]
        } : p
      ));
      // If I bought it, add to my properties
      if (data.playerId === currentPlayerId) {
        setMyProperties(prev => [...prev, { position: data.position, houses: 0, hotels: 0, isMortgaged: false }]);
      }
    };

    const handlePropertyUpgraded = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      const cellName = boardDataRef.current.find(c => c.position === data.position)?.name || 'Khu Đất';
      if (data.playerId !== currentPlayerId) showActionToast(`${playerName} vừa nâng cấp ${cellName}!`, 'success');

      setPlayers(prev => prev.map(p =>
        p.id === data.playerId ? {
          ...p,
          balance: data.newBalance,
          properties: (p.properties || []).map((prop: any) => prop.position === data.position ? { ...prop, houses: data.propertyDetails.houses, hotels: data.propertyDetails.hotels } : prop)
        } : p
      ));
      if (data.playerId === currentPlayerId) {
        setMyProperties(prev => prev.map(prop => prop.position === data.position ? { ...prop, houses: data.propertyDetails.houses, hotels: data.propertyDetails.hotels } : prop));
      }
    };

    const handleJailFinePaid = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      if (data.playerId !== currentPlayerId) showActionToast(`${playerName} vừa trả $50 để ra tù!`, 'info');

      setPlayers(prev => prev.map(p =>
        p.id === data.playerId ? { ...p, balance: data.newBalance, jailTurns: 0 } : p
      ));
      // Reset toàn bộ trạng thái tù — cho phép player roll ngay
      setShowJailOptions(false);
      setWaitingForAction(false);
      setPendingNextTurnId(null);
      setCurrentLandedCell(null);
    };

    const handleRentPaid = (data: any) => {
      const payerName = playersRef.current.find(p => p.id === data.payerId)?.user?.username || 'Ai đó';
      const ownerName = playersRef.current.find(p => p.id === data.ownerId)?.user?.username || 'Ai đó';
      if (data.payerId !== currentPlayerId && data.ownerId !== currentPlayerId) {
        showActionToast(`${payerName} vừa nộp tô cho ${ownerName}!`, 'error');
      } else if (data.ownerId === currentPlayerId) {
        showActionToast(`${payerName} vừa nộp tô cho bạn!`, 'success');
      }

      // Cập nhật balance cả người trả lẫn người nhận
      setPlayers(prev => prev.map(p => {
        if (p.id === data.payerId) return { ...p, balance: data.payerNewBalance };
        if (p.id === data.ownerId) return { ...p, balance: data.ownerNewBalance };
        return p;
      }));
      // Dùng nextTurnId từ server — tránh stale closure của pendingNextTurnId
      setCurrentLandedCell(null);
      setCurrentPropertyOwnerId(null);
      setCurrentPropertyDetails(null);
      setRentPaidThisTurn(0);
      setWaitingForAction(false);
      
      if (data.nextTurnId) {
        setCurrentTurnId(data.nextTurnId);
        if (data.payerId === currentPlayerId && data.nextTurnId !== currentPlayerId) {
          socketService.endTurn(testSessionId, data.nextTurnId);
        }
      }
    };

    const handleUtilityRentResolved = (data: any) => {
      const payerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      const ownerName = playersRef.current.find(p => p.id === data.ownerId)?.user?.username || 'Ai đó';
      
      if (data.playerId !== currentPlayerId && data.ownerId !== currentPlayerId) {
        showActionToast(`${payerName} vừa trả $${data.rentAmount} tiền dịch vụ cho ${ownerName}!`, 'error');
      } else if (data.ownerId === currentPlayerId) {
        showActionToast(`${payerName} vừa trả $${data.rentAmount} tiền dịch vụ cho bạn!`, 'success');
      }

      // Cập nhật balance
      setPlayers(prev => prev.map(p =>
        p.id === data.playerId ? { ...p, balance: data.newBalance } : p
      ));
      // Hiển thị kết quả tung xúc xắc
      setUtilityRollResult({
        dice1: data.utilityDice.dice1,
        dice2: data.utilityDice.dice2,
        total: data.utilityDice.total,
        amount: data.rentAmount,
      });
      setUtilityRollPending(null);
      // Auto-close sau 3s và chuyển lượt
      setTimeout(() => {
        setUtilityRollResult(null);
        commitTurn();
      }, 3000);
    };

    const handlePropertyMortgaged = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      const cellName = boardDataRef.current.find(c => c.position === data.position)?.name || 'Khu Đất';
      
      if (data.playerId !== currentPlayerId) {
        showActionToast(`${playerName} đã thế chấp ${cellName}!`, 'warning');
      } else {
        showActionToast(`Bạn đã thế chấp ${cellName} và nhận được $${data.mortgageValue}!`, 'success');
      }

      const mortgagedAtRoll = data.mortgagedAtRoll ?? null;
      setPlayers(prev => prev.map(p => p.id === data.playerId ? {
        ...p,
        balance: data.newBalance,
        properties: (p.properties || []).map((prop: any) => prop.position === data.position ? { ...prop, isMortgaged: true, mortgagedAtRoll } : prop)
      } : p));
      if (data.playerId === currentPlayerId) {
        setMyProperties(prev => prev.map(prop => prop.position === data.position ? { ...prop, isMortgaged: true, mortgagedAtRoll } : prop));
      }
      setCurrentPropertyDetails((prev: any) => prev ? { ...prev, isMortgaged: true, mortgagedAtRoll } : prev);
    };

    const handlePropertyUnmortgaged = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      const cellName = boardDataRef.current.find(c => c.position === data.position)?.name || 'Khu Đất';
      if (data.playerId !== currentPlayerId) showActionToast(`${playerName} đã chuộc lại ${cellName}!`, 'info');

      setPlayers(prev => prev.map(p => p.id === data.playerId ? {
        ...p,
        balance: data.newBalance,
        properties: (p.properties || []).map((prop: any) => prop.position === data.position ? { ...prop, isMortgaged: false, mortgagedAtRoll: null } : prop)
      } : p));
      if (data.playerId === currentPlayerId) {
        setMyProperties(prev => prev.map(prop => prop.position === data.position ? { ...prop, isMortgaged: false, mortgagedAtRoll: null } : prop));
      }
      setCurrentPropertyDetails((prev: any) => prev ? { ...prev, isMortgaged: false, mortgagedAtRoll: null } : prev);
    };

    const handleJailCardUsed = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      if (data.playerId !== currentPlayerId) showActionToast(`${playerName} vừa dùng thẻ ra tù!`, 'info');

      setPlayers(prev => prev.map(p => p.id === data.playerId ? { ...p, getOutOfJailFreeCards: data.getOutOfJailFreeCards, jailTurns: 0 } : p));
      setShowJailOptions(false);
      setWaitingForAction(false);
      setPendingNextTurnId(null);
      setCurrentLandedCell(null);
    };

    const handleGameReset = () => { 
      // Re-fetch React state
      import('@/game/services/api.service').then(({ apiService }) => {
        apiService.getGameState(testSessionId).then(data => {
          setPlayers(data.players || []);
          setCurrentTurnId(data.boardState?.currentTurnId || null);
        });
        apiService.getMyProperties(testSessionId, currentPlayerId).then(props => {
          setMyProperties(props);
        });
      });
      // Restart Phaser Scene
      if (gameRef.current) {
        gameRef.current.scene.keys.MainScene.scene.restart({ sessionId: testSessionId, playerId: currentPlayerId });
      }
    };

    const handleRoomDeleted = () => {
      localStorage.removeItem('monopoly_roomId');
      alert('Phòng đã bị xóa bởi một người chơi khác!');
      window.location.reload();
    };

    const handlePlayerJoined = () => {
      import('@/game/services/api.service').then(({ apiService }) => {
        apiService.getGameState(testSessionId).then(data => {
          setPlayers(data.players || []);
          setCurrentTurnId(data.boardState?.currentTurnId || null);
        });
      });
    };

    const handleTurnEnded = (data: any) => {
      // Nếu Dice3DModal vẫn đang mở khi TURN_ENDED đến sớm, hủy modal cũ và chốt vị trí luôn
      if (dice3DDataRef.current?.isOpen) {
        const staleData = dice3DDataRef.current.moveData;
        dice3DDataRef.current = null;
        setDice3DData(null);
        window.dispatchEvent(
          new CustomEvent('startPlayerMove', {
            detail: { ...staleData, skipAnimation: true, skipDoneEvent: true },
          }),
        );
      }

      setCurrentTurnId(data.nextTurnId);
      if (data.skippedOfflinePlayerId) {
        const skippedName =
          playersRef.current.find(p => p.id === data.skippedOfflinePlayerId)?.user?.username || 'Người chơi';
        showActionToast(`Đã bỏ qua lượt của ${skippedName} (OFFLINE).`, 'info');
      }
      setCurrentLandedCell(null);
      setCurrentPropertyOwnerId(null);
      setCurrentPropertyDetails(null);
      setRentPaidThisTurn(0);
      setActiveCard(null);
      setUtilityRollPending(null);
      setUtilityRollResult(null);

      // Nếu người chơi sắp tới lượt đang ở tù, mở luôn modal ở đây thay vì
      // chỉ dựa vào effect riêng (tránh race khiến modal không hiện ở lượt tù đầu tiên)
      const nextPlayer = playersRef.current.find(p => p.id === data.nextTurnId);
      if (nextPlayer && nextPlayer.jailTurns > 0) {
        setShowJailOptions(true);
        setWaitingForAction(true);
      } else {
        setShowJailOptions(false);
        setWaitingForAction(false);
      }

      pendingMoveDataRef.current = null; // Clear pending move to prevent stale popups if animation finishes late
    };

    const handleAuctionStarted = (data: any) => {
      setAuctionData(data);
      setIsAuctionModalOpen(true);
      setCurrentLandedCell(null); 
      setWaitingForAction(true);
    };

    const handleAuctionUpdated = (data: any) => {
      setAuctionData(data);
    };

    const handleAuctionEnded = (data: any) => {
      setAuctionData(null);
      setIsAuctionModalOpen(false);
      
      if (data.winnerId !== null) {
        const winnerName = playersRef.current.find(p => p.id === data.winnerId)?.user?.username || 'Ai đó';
        const cellName = boardDataRef.current.find(c => c.position === data.position)?.name || 'Khu Đất';
        showActionToast(`${winnerName} đã trúng đấu giá ${cellName} với giá $${data.finalPrice}!`, 'success');
        
        setPlayers(prev => prev.map(p =>
          p.id === data.winnerId ? {
            ...p,
            balance: p.balance - data.finalPrice,
            properties: [...(p.properties || []), { position: data.position, houses: 0, hotels: 0, isMortgaged: false }]
          } : p
        ));
        if (data.winnerId === currentPlayerId) {
          setMyProperties(prev => [...prev, { position: data.position, houses: 0, hotels: 0, isMortgaged: false }]);
        }
      } else {
        showActionToast('Phiên đấu giá kết thúc, không ai mua.', 'info');
      }

      setPendingNextTurnId(data.nextTurnId);
      commitTurn(data.nextTurnId);
    };

    const handlePlayerBankrupt = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      showActionToast(`${playerName} ĐÃ PHÁ SẢN!`, 'error');
      setPlayers(prev => prev.map(p => p.id === data.playerId ? { ...p, isBankrupt: true } : p));
      
      // Clear their properties locally
      setPlayers(prev => prev.map(p => p.id === data.playerId ? { ...p, properties: [] } : p));
    };

    const handlePlayerLeft = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      showActionToast(`${playerName} đã rời phòng.`, 'warning');
      if (data.removed) {
        setPlayers(prev => prev.filter(p => p.id !== data.playerId));
      }
      if (data.nextTurnId) {
        setCurrentTurnId(data.nextTurnId);
      }
    };

    const handlePlayerStatusChanged = (data: any) => {
      setPlayers(prev =>
        prev.map(p =>
          p.id === data.playerId
            ? {
                ...p,
                connectionStatus: data.connectionStatus,
                lastSeen: data.lastSeen ?? p.lastSeen,
              }
            : p
        )
      );
      if (data.playerId !== currentPlayerId) {
        const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username;
        if (playerName && data.connectionStatus === 'OFFLINE') {
          showActionToast(`${playerName} vừa mất kết nối (OFFLINE).`, 'warning');
        } else if (playerName && data.connectionStatus === 'ONLINE') {
          showActionToast(`${playerName} đã kết nối lại.`, 'info');
        }
      }
    };

    const handleSkipTurnError = (msg: string) => {
      showActionToast(msg, 'error');
    };

    const handleVoteEndUpdated = (data: any) => {
      setVoteEndData({
        isOpen: true,
        votes: data.votes,
        threshold: data.threshold,
        proposerId: data.votes[0],
      });
    };

    const handleVoteEndCancelled = () => {
      setVoteEndData(null);
      showActionToast('Đề xuất nghỉ game đã bị từ chối. Trò chơi vẫn tiếp tục!', 'info');
    };

    const handleGameOver = (data: any) => {
      setRankingData(data.ranking);
      setIsGameOver(true);
      setVoteEndData(null); // Close voting modal if open
    };

    const handleRollError = (msg: string) => {
      setIsRolling(false);
      showActionToast(`Lỗi tung xúc xắc: ${msg}`, 'error');
    };

    socketService.on('PLAYER_MOVED', handlePlayerMoved);
    socketService.on('PROPERTY_BOUGHT', handlePropertyBought);
    socketService.on('PROPERTY_UPGRADED', handlePropertyUpgraded);
    socketService.on('JAIL_FINE_PAID', handleJailFinePaid);
    socketService.on('RENT_PAID', handleRentPaid);
    socketService.on('UTILITY_RENT_RESOLVED', handleUtilityRentResolved);
    socketService.on('PROPERTY_MORTGAGED', handlePropertyMortgaged);
    socketService.on('PROPERTY_UNMORTGAGED', handlePropertyUnmortgaged);
    socketService.on('JAIL_CARD_USED', handleJailCardUsed);
    socketService.on('GAME_RESET', handleGameReset);
    socketService.on('ROOM_DELETED', handleRoomDeleted);
    socketService.on('PLAYER_JOINED', handlePlayerJoined);
    socketService.on('TURN_ENDED', handleTurnEnded);
    socketService.on('AUCTION_STARTED', handleAuctionStarted);
    socketService.on('AUCTION_UPDATED', handleAuctionUpdated);
    socketService.on('AUCTION_ENDED', handleAuctionEnded);
    socketService.on('PLAYER_BANKRUPT', handlePlayerBankrupt);
    socketService.on('PLAYER_LEFT', handlePlayerLeft);
    socketService.on('PLAYER_STATUS_CHANGED', handlePlayerStatusChanged);
    socketService.on('VOTE_END_UPDATED', handleVoteEndUpdated);
    socketService.on('VOTE_END_CANCELLED', handleVoteEndCancelled);
    socketService.on('GAME_OVER', handleGameOver);
    socketService.on('ROLL_ERROR', handleRollError);
    socketService.on('SKIP_TURN_ERROR', handleSkipTurnError);

    return () => {
      socketService.off('PLAYER_MOVED', handlePlayerMoved);
      socketService.off('PROPERTY_BOUGHT', handlePropertyBought);
      socketService.off('PROPERTY_UPGRADED', handlePropertyUpgraded);
      socketService.off('JAIL_FINE_PAID', handleJailFinePaid);
      socketService.off('RENT_PAID', handleRentPaid);
      socketService.off('UTILITY_RENT_RESOLVED', handleUtilityRentResolved);
      socketService.off('PROPERTY_MORTGAGED', handlePropertyMortgaged);
      socketService.off('PROPERTY_UNMORTGAGED', handlePropertyUnmortgaged);
      socketService.off('JAIL_CARD_USED', handleJailCardUsed);
      socketService.off('GAME_RESET', handleGameReset);
      socketService.off('ROOM_DELETED', handleRoomDeleted);
      socketService.off('PLAYER_JOINED', handlePlayerJoined);
      socketService.off('TURN_ENDED', handleTurnEnded);
      socketService.off('AUCTION_STARTED', handleAuctionStarted);
      socketService.off('AUCTION_UPDATED', handleAuctionUpdated);
      socketService.off('AUCTION_ENDED', handleAuctionEnded);
      socketService.off('PLAYER_BANKRUPT', handlePlayerBankrupt);
      socketService.off('PLAYER_LEFT', handlePlayerLeft);
      socketService.off('PLAYER_STATUS_CHANGED', handlePlayerStatusChanged);
      socketService.off('VOTE_END_UPDATED', handleVoteEndUpdated);
      socketService.off('VOTE_END_CANCELLED', handleVoteEndCancelled);
      socketService.off('GAME_OVER', handleGameOver);
      socketService.off('ROLL_ERROR', handleRollError);
      socketService.off('SKIP_TURN_ERROR', handleSkipTurnError);
    };
  }, [currentTurnId, testSessionId, currentPlayerId, commitTurn]);

  // ─── Xử lý sau khi animation Phaser hoàn thành ────────────────────────────
  useEffect(() => {
    const onAnimationDone = (event: Event) => {
      const data = pendingMoveDataRef.current;
      if (!data) return;
      const donePlayerId = (event as CustomEvent)?.detail?.playerId;
      if (donePlayerId && donePlayerId !== data.playerId) return;
      pendingMoveDataRef.current = null;

      // Đảm bảo position luôn khớp newPosition
      setPlayers(prev => prev.map(p =>
        p.id === data.playerId ? { ...p, position: data.newPosition } : p
      ));

      const isPropertyCell =
        data.landedCell &&
        ['PROPERTY', 'RAILROAD', 'UTILITY'].includes(data.landedCell.type);

      const isSpecialCell =
        data.landedCell &&
        ['CHANCE', 'COMMUNITY_CHEST', 'INCOME_TAX', 'LUXURY_TAX', 'GO_TO_JAIL'].includes(data.landedCell.type);

      if (isPropertyCell) {
        if (data.landedCell.type === 'UTILITY' && data.needsUtilityRoll) {
          setUtilityRollPending({
            multiplier: data.utilityMultiplier,
            position: data.landedCell.position,
          });
          setCurrentPropertyOwnerId(data.propertyOwnerId ?? null);
          setWaitingForAction(true);
          setPendingNextTurnId(data.nextTurnId ?? null);
        } else {
          setCurrentLandedCell(data.landedCell);
          setCurrentPropertyOwnerId(data.propertyOwnerId ?? null);
          setCurrentPropertyDetails(data.propertyDetails ?? null);
          setShowPropertyDetails(false);
          setWaitingForAction(true);
          if (data.rentPaid > 0) {
            setRentPaidThisTurn(data.rentPaid);
            setRentToast({ amount: data.rentPaid });
            setTimeout(() => setRentToast(null), 4000);
          }
          setPendingNextTurnId(data.nextTurnId ?? null);
        }
      } else if (isSpecialCell) {
        if ((data.chanceCard || data.communityChestCard) && !data.isCardEffect) {
          const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
          showActionToast(`${playerName} vừa rút thẻ ${data.chanceCard ? 'Cơ Hội' : 'Khí Vận'}!`, 'info');
          setActiveCard(data.chanceCard || data.communityChestCard);
          setWaitingForAction(true);
          setPendingNextTurnId(data.nextTurnId ?? null);
        } else if (data.landedCell.type === 'GO_TO_JAIL') {
          const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
          showActionToast(`${playerName} vừa bị bắt vào tù!`, 'error');
          if (data.nextTurnId) setCurrentTurnId(data.nextTurnId);
        } else {
          if (data.landedCell.type === 'INCOME_TAX' || data.landedCell.type === 'LUXURY_TAX') {
            const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
            const taxAmount = data.landedCell.price || 0;
            showActionToast(`${playerName} vừa bị nộp thuế $${taxAmount}!`, 'warning');
          }
          if (data.nextTurnId) {
            setCurrentTurnId(data.nextTurnId);
            setWaitingForAction(false); // Quan trọng để mở khóa nút tung xúc xắc hoặc cho phép chuyển turn
            if (data.playerId === currentPlayerId && data.nextTurnId !== currentPlayerId) {
              socketService.endTurn(testSessionId, data.nextTurnId);
            }
          }
        }
      } else {
        if (data.nextTurnId) {
          setCurrentTurnId(data.nextTurnId);
          setWaitingForAction(false);
          if (data.playerId === currentPlayerId && data.nextTurnId !== currentPlayerId) {
            socketService.endTurn(testSessionId, data.nextTurnId);
          }
        }
      }
    };

    window.addEventListener('playerAnimationDone', onAnimationDone);
    return () =>
      window.removeEventListener('playerAnimationDone', onAnimationDone);
  }, [currentPlayerId, testSessionId]);

  useEffect(() => {
    // If turn changed and player is in jail, show options (only if it's MY turn)
    if (currentTurnId && currentTurnId === currentPlayerId && !pendingMoveDataRef.current) {
      const p = players.find(p => p.id === currentTurnId);
      if (p && p.jailTurns > 0) {
        setShowJailOptions(true);
        setWaitingForAction(true);
      }
    }
  }, [currentTurnId, players, currentPlayerId]);

  const handleRollDice = () => {
    if (isRolling || waitingForAction || !currentTurnId) return;
    setIsRolling(true);
    setCurrentLandedCell(null);
    socketService.rollDice(testSessionId, currentTurnId);
  };

  const handleBuyProperty = () => {
    if (!currentTurnId || !currentLandedCell) return;
    socketService.buyProperty(testSessionId, currentTurnId, currentLandedCell.position);
    commitTurn();
  };

  const handleSkipProperty = () => {
    if (currentPropertyOwnerId !== null) {
      commitTurn();
      return;
    }
    if (pendingNextTurnId && currentLandedCell) {
      socketService.declineProperty(
        testSessionId,
        currentLandedCell.position,
        pendingNextTurnId,
        currentPlayerId,
      );
    }
    setCurrentLandedCell(null);
  };

  const handleUpgradeProperty = () => {
    if (!currentTurnId || !currentLandedCell) return;
    socketService.upgradeProperty(testSessionId, currentTurnId, currentLandedCell.position);
    commitTurn();
  };

  const handleSkipUpgrade = () => commitTurn();
  const handleAcknowledgeRent = () => {
    // Gọi PAY_RENT — server sẽ trừ tiền thực sự và broadcast RENT_PAID
    if (!currentTurnId || !currentLandedCell) return;
    socketService.payRent(testSessionId, currentTurnId, currentLandedCell.position);
    // commitTurn sẽ chạy sau khi nhận RENT_PAID
  };
  const handleAcknowledgeCard = () => {
    if (!currentTurnId || !activeCard) return;
    socketService.applyCardEffect(testSessionId, currentTurnId, activeCard);
    setActiveCard(null); // Đóng modal và chờ hiệu ứng di chuyển/trừ tiền từ backend
  };

  const handlePayJailFine = () => {
    if (!currentTurnId) return;
    socketService.payJailFine(testSessionId, currentTurnId);
  };

  const handleUseJailCard = () => {
    if (!currentTurnId) return;
    socketService.useJailCard(testSessionId, currentTurnId);
  };

  const handleRollForJail = () => {
    // Bypass waitingForAction guard — gọi thẳng socket vì jail modal đang giữ waitingForAction=true
    if (isRolling || !currentTurnId) return;
    setShowJailOptions(false);
    setWaitingForAction(false);
    setIsRolling(true);
    setCurrentLandedCell(null);
    socketService.rollDice(testSessionId, currentTurnId);
  };

  const handleRollUtility = () => {
    if (!currentTurnId || !utilityRollPending) return;
    socketService.rollUtility(testSessionId, currentTurnId, utilityRollPending.position);
  };

  const handleResetGame = () => socketService.resetGame(testSessionId);

  const handleUnmortgageProperty = () => {
    if (!currentTurnId || !currentLandedCell) return;
    socketService.unmortgageProperty(
      testSessionId,
      currentTurnId,
      currentLandedCell.position,
    );
  };

  const currentTurnPlayer = players.find((p) => p.id === currentTurnId) ?? null;
  const currentTurnName = currentTurnPlayer?.user?.username ?? null;
  const currentTurnBalance: number = currentTurnPlayer?.balance ?? 0;
  const myPlayer = players.find((p) => p.id === currentPlayerId) ?? null;
  const myBalance: number = myPlayer?.balance ?? 0;
  const currentPlayerProperties = myProperties;
  const canRoll = isReady && !isRolling && !waitingForAction && !!currentTurnId && currentTurnId === currentPlayerId;

  const isCurrentTurnOffline =
    !isSpectator &&
    !!currentTurnPlayer &&
    !currentTurnPlayer.isBankrupt &&
    currentTurnPlayer.id !== currentPlayerId &&
    currentTurnPlayer.connectionStatus === 'OFFLINE';

  useEffect(() => {
    if (!isCurrentTurnOffline) return;
    setOfflineNowTick(Date.now());
    const timer = setInterval(() => setOfflineNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isCurrentTurnOffline, currentTurnId]);

  const offlineElapsedSec =
    isCurrentTurnOffline && currentTurnPlayer?.lastSeen
      ? Math.max(0, Math.floor((offlineNowTick - new Date(currentTurnPlayer.lastSeen).getTime()) / 1000))
      : 0;
  const offlineSkipRemainingSec = Math.max(0, 60 - offlineElapsedSec);

  return (
    <div className="fixed inset-0 h-dvh w-screen bg-sky-island overflow-hidden flex items-center justify-center text-slate-900 font-sans select-none">
      {/* Drifting Sky Clouds backdrop */}
      <div className="cloud-particle w-96 h-96 -top-20 -left-20" />
      <div className="cloud-particle w-[500px] h-[500px] top-1/3 -right-32" style={{ animationDelay: '-8s' }} />
      <div className="cloud-particle w-80 h-80 -bottom-20 left-1/4" style={{ animationDelay: '-16s' }} />

      <PlayerScoreboard
        sessionId={testSessionId}
        currentPlayerId={currentPlayerId}
        players={players}
        currentTurnId={currentTurnId}
      />

      {/* 3D Diorama Orbit Scene */}
      <div
        ref={sceneRef}
        className="diorama-perspective-scene z-10 cursor-grab active:cursor-grabbing"
        onMouseDown={handleBoardMouseDown}
        onMouseMove={handleBoardMouseMove}
        onMouseUp={handleBoardMouseUp}
        onMouseLeave={handleBoardMouseUp}
        onDoubleClick={() => setZoomLevel(1)}
      >
        {/* 3D Floating Island Block Container */}
        <div
          className="diorama-island-block"
          style={{
            transform: `translateY(${rotX > 10 ? -24 : -10}px) scale(${boardScale * zoomLevel}) rotateX(${rotX}deg) rotateZ(${rotZ}deg)`,
            transition: isDraggingBoard ? 'none' : 'transform 0.18s cubic-bezier(0.2, 0.8, 0.2, 1)',
          }}
        >
          {/* Floating Shadow gắn trực tiếp dưới đáy đảo */}
          <div className="diorama-island-shadow" />

          {/* Mặt đáy bịt kín */}
          <div className="diorama-wall-under" />

          {/* 4 Vách đất chân đế đồng bộ */}
          <div className="diorama-wall diorama-wall-south" />
          <div className="diorama-wall diorama-wall-east" />
          <div className="diorama-wall diorama-wall-west" />
          <div className="diorama-wall diorama-wall-north" />

          {/* Mặt đảo trên (Vành cỏ + Khung gỗ ôm khít Phaser Canvas 800x800) */}
          <div className="diorama-top-deck">
            <div className="diorama-board-tray">
              <div
                id="phaser-container"
                className="w-[800px] h-[800px] rounded-md overflow-hidden bg-[#0f5132]"
              />
            </div>
          </div>

          {/* Lớp Nhà 3D, Khách sạn 3D và Nhân vật 3D đứng nổi trên mặt bàn cờ */}
          <Board3DPiecesLayer
            players={players}
            currentTurnId={currentTurnId}
            rotX={rotX}
            rotZ={rotZ}
            pendingDicePlayerId={dice3DData?.isOpen ? dice3DData.moveData?.playerId ?? null : null}
          />
        </div>
      </div>

      {/* Floating 3D Orbit & Zoom Control Bar */}
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-40 bg-panel-tactile px-3.5 py-2 rounded-2xl flex items-center gap-2">
        {/* Xoay bàn cờ */}
        <button
          onClick={() => setRotZ((prev) => prev - 90)}
          className="btn-3d-base btn-3d-slate p-2 text-xs rounded-full flex items-center justify-center"
          title="Xoay trái 90°"
        >
          <RotateCcw className="w-3.5 h-3.5 text-slate-700" />
        </button>
        <button
          onClick={() => setRotZ((prev) => prev + 90)}
          className="btn-3d-base btn-3d-slate p-2 text-xs rounded-full flex items-center justify-center"
          title="Xoay phải 90°"
        >
          <RotateCw className="w-3.5 h-3.5 text-slate-700" />
        </button>

        <div className="h-5 w-[1.5px] bg-[#d6cbb5] mx-0.5" />

        {/* Phóng to / Thu nhỏ đồng bộ với con lăn chuột */}
        <button
          onClick={() => setZoomLevel((prev) => clampZoom(prev - 0.15))}
          disabled={zoomLevel <= 0.65}
          className="btn-3d-base btn-3d-slate p-2 text-xs rounded-full flex items-center justify-center"
          title="Thu nhỏ bàn cờ"
        >
          <ZoomOut className="w-3.5 h-3.5 text-slate-700" />
        </button>
        <button
          onClick={() => setZoomLevel(1)}
          className="px-2 py-1 rounded-xl text-[11px] font-display font-black text-slate-800 hover:bg-[#f3ede0] transition-colors min-w-[46px] text-center cursor-pointer"
          title="Nhấn để đặt lại 100%"
        >
          {Math.round(zoomLevel * 100)}%
        </button>
        <button
          onClick={() => setZoomLevel((prev) => clampZoom(prev + 0.15))}
          disabled={zoomLevel >= 1.8}
          className="btn-3d-base btn-3d-slate p-2 text-xs rounded-full flex items-center justify-center"
          title="Phóng to bàn cờ"
        >
          <ZoomIn className="w-3.5 h-3.5 text-slate-700" />
        </button>

        <div className="h-5 w-[1.5px] bg-[#d6cbb5] mx-0.5" />

        {/* Các góc nhìn nhanh */}
        <button
          onClick={() => {
            setRotX(46);
            setRotZ(0);
          }}
          className={`btn-3d-base px-3 py-1.5 text-[11px] flex items-center gap-1.5 ${
            rotX === 46 && rotZ === 0 ? 'btn-3d-emerald' : 'btn-3d-slate'
          }`}
        >
          <Compass className="w-3.5 h-3.5" /> 3D
        </button>

        <button
          onClick={() => {
            setRotX(50);
            setRotZ(-35);
          }}
          className={`btn-3d-base px-3 py-1.5 text-[11px] flex items-center gap-1.5 ${
            rotX === 50 && rotZ === -35 ? 'btn-3d-emerald' : 'btn-3d-slate'
          }`}
        >
          <Compass className="w-3.5 h-3.5" /> ISOMETRIC
        </button>

        <button
          onClick={() => {
            setRotX(0);
            setRotZ(0);
          }}
          className={`btn-3d-base px-3 py-1.5 text-[11px] flex items-center gap-1.5 ${
            rotX === 0 && rotZ === 0 ? 'btn-3d-emerald' : 'btn-3d-slate'
          }`}
        >
          <Eye className="w-3.5 h-3.5" /> TOP-DOWN
        </button>
      </div>

      {/* ── Unified Right-Side HUD Column (Không bao giờ đè nhau) ───────────── */}
      <div className="absolute top-5 right-6 bottom-5 w-80 z-40 flex flex-col gap-3 pointer-events-none">
        {/* 1. Thanh hành động phòng + Menu Dev Tools thu gọn */}
        <div className="flex items-center justify-end gap-2 pointer-events-auto relative shrink-0">
          <button
            onClick={() => setShowDevTools((prev) => !prev)}
            className={`btn-3d-base p-2 text-xs rounded-2xl ${
              showDevTools ? 'btn-3d-gold' : 'btn-3d-slate'
            }`}
            title="Công cụ test (Dev Tools)"
          >
            <Wrench className="w-4 h-4" />
          </button>

          {!isSpectator && (
            <button
              onClick={() => {
                if (window.confirm('Bạn muốn đề xuất kết thúc game ngay bây giờ và tính bảng xếp hạng?')) {
                  socketService.voteEndGame(testSessionId, currentPlayerId);
                }
              }}
              className="btn-3d-base btn-3d-gold py-2 px-3 text-xs flex items-center gap-1.5"
            >
              <Flag className="w-3.5 h-3.5 text-white" /> Nghỉ Game
            </button>
          )}

          <button
            onClick={() => {
              if (
                window.confirm(
                  'Bạn có chắc chắn muốn rời phòng? Nếu ván đang diễn ra, bạn sẽ bị xử thua ngay lập tức!'
                )
              ) {
                socketService.leaveRoom(testSessionId, currentPlayerId, () => {
                  window.location.href = '/lobby';
                });
              }
            }}
            className="btn-3d-base btn-3d-slate py-2 px-3 text-xs flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5 text-slate-700" /> Rời Phòng
          </button>

          {/* Popover Dev Tools thả xuống gọn gàng */}
          {showDevTools && (
            <div className="absolute top-12 right-0 w-56 bg-modal-tactile rounded-2xl p-3 flex flex-col gap-2 z-50">
              <div className="text-[10px] font-extrabold uppercase tracking-widest text-slate-500 px-1">
                Công cụ kiểm thử
              </div>
              <button
                onClick={() => {
                  if (currentTurnId) socketService.forceGoToJail(testSessionId, currentTurnId);
                  setShowDevTools(false);
                }}
                className="btn-3d-base btn-3d-slate py-2 px-3 text-xs flex items-center justify-start gap-2 w-full"
              >
                <Siren className="w-3.5 h-3.5 text-red-600" /> Test Vào Tù
              </button>
              <button
                onClick={() => {
                  handleResetGame();
                  setShowDevTools(false);
                }}
                className="btn-3d-base btn-3d-gold py-2 px-3 text-xs flex items-center justify-start gap-2 w-full"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-950" /> Reset Data
              </button>
              <button
                onClick={() => {
                  if (confirm('Bạn có chắc muốn xóa phòng này? Tất cả người chơi sẽ bị đuổi ra sảnh.')) {
                    socketService.deleteRoom(testSessionId);
                  }
                }}
                className="btn-3d-base btn-3d-ruby py-2 px-3 text-xs flex items-center justify-start gap-2 w-full"
              >
                <Trash2 className="w-3.5 h-3.5 text-white" /> Xóa Phòng
              </button>
            </div>
          )}
        </div>

        {/* 2. Bảng Tài sản của bạn (tự co giãn & cuộn bên trong, có thể thu gọn) */}
        {!isSpectator && (
          <div
            className={`bg-panel-tactile rounded-2xl p-4 flex flex-col pointer-events-auto transition-all ${
              isInventoryOpen && currentPlayerProperties.length > 0 ? 'max-h-[48vh] min-h-0' : 'shrink-0'
            }`}
          >
            <button
              onClick={() => setIsInventoryOpen((prev) => !prev)}
              className={`w-full text-slate-900 font-display font-black text-base flex justify-between items-center tracking-wider cursor-pointer ${
                isInventoryOpen ? 'border-b-2 border-[#d6cbb5] pb-2.5 mb-2.5' : ''
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Briefcase className="w-4 h-4 text-emerald-700" /> TÀI SẢN CỦA BẠN
              </span>
              <span className="flex items-center gap-1.5">
                <span className="bg-emerald-100 text-emerald-800 border border-emerald-700/40 font-display text-xs px-2.5 py-0.5 rounded-full font-bold">
                  {currentPlayerProperties.length}
                </span>
                {isInventoryOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-500" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500" />
                )}
              </span>
            </button>

            {isInventoryOpen && (
              <div className="overflow-y-auto flex-1 flex flex-col gap-2.5 pr-1 custom-scrollbar">
                {currentPlayerProperties.length === 0 ? (
                  <div className="bg-inset-well border-dashed border-[#c7ba9e] text-slate-500 text-xs text-center py-5 italic rounded-xl font-medium">
                    Chưa sở hữu tài sản nào
                  </div>
                ) : (
                  currentPlayerProperties.map((prop: any) => {
                    const cellDef = boardData.find((c) => c.position === prop.position);
                    if (!cellDef) return null;
                    const isMortgaged = prop.isMortgaged;
                    const hasHouses = prop.houses > 0 || prop.hotels > 0;
                    const mortgageValue = Math.floor((cellDef.price || 0) / 2);
                    const unmortgageCost = Math.ceil((mortgageValue * 11) / 10);
                    const isMyTurn = currentTurnId === currentPlayerId;
                    const myRollCount = myPlayer?.rollCount ?? 0;
                    const remainingCooldownRolls =
                      isMortgaged && prop.mortgagedAtRoll !== null && prop.mortgagedAtRoll !== undefined
                        ? Math.max(0, 2 - (myRollCount - prop.mortgagedAtRoll))
                        : 0;

                    return (
                      <div
                        key={prop.position}
                        className={`bg-inset-well rounded-xl p-3 flex flex-col gap-2 border-l-4 ${
                          isMortgaged ? 'border-l-red-600 opacity-75' : 'border-l-emerald-600'
                        }`}
                      >
                        <div className="flex justify-between items-start gap-2">
                          <div className="min-w-0">
                            <div className="text-slate-900 font-bold text-sm leading-tight truncate">
                              {cellDef.name}
                            </div>
                            <div className="text-slate-600 text-xs mt-1 font-semibold flex items-center gap-1">
                              {isMortgaged ? (
                                <>
                                  <Lock className="w-3.5 h-3.5 text-red-600 inline" />{' '}
                                  {remainingCooldownRolls > 0
                                    ? `Thế chấp · chờ ${remainingCooldownRolls} lần đổ`
                                    : 'Đang thế chấp'}
                                </>
                              ) : hasHouses ? (
                                <>
                                  <Home className="w-3.5 h-3.5 text-emerald-700 inline" /> {prop.houses} Nhà,{' '}
                                  <Hotel className="w-3.5 h-3.5 text-amber-700 inline ml-1" /> {prop.hotels} KS
                                </>
                              ) : (
                                <>
                                  <Sparkles className="w-3.5 h-3.5 text-slate-400 inline" /> Chưa xây nhà
                                </>
                              )}
                            </div>
                          </div>
                          {isMortgaged ? (
                            <button
                              onClick={() =>
                                socketService.unmortgageProperty(testSessionId, currentPlayerId, prop.position)
                              }
                              disabled={myBalance < unmortgageCost || !isMyTurn || remainingCooldownRolls > 0}
                              title={
                                remainingCooldownRolls > 0
                                  ? `Cần đổ xúc xắc thêm ${remainingCooldownRolls} lần nữa mới có thể chuộc`
                                  : `Chuộc lại với giá $${unmortgageCost}`
                              }
                              className="btn-3d-base btn-3d-emerald text-[11px] py-1.5 px-2.5 shrink-0"
                            >
                              {remainingCooldownRolls > 0
                                ? `CHỜ ${remainingCooldownRolls} LẦN ĐỔ`
                                : `CHUỘC $${unmortgageCost}`}
                            </button>
                          ) : (
                            <button
                              onClick={() =>
                                socketService.mortgageProperty(testSessionId, currentPlayerId, prop.position)
                              }
                              disabled={hasHouses || !isMyTurn}
                              className="btn-3d-base btn-3d-ruby text-[11px] py-1.5 px-2.5 shrink-0"
                              title={hasHouses ? 'Cần bán nhà/khách sạn trước' : 'Thế chấp nhận nửa giá'}
                            >
                              THẾ CHẤP +${mortgageValue}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}

        {/* Đẩy cụm hành động xuống đáy cột */}
        <div className="flex-1" />

        {/* 3. Khối trạng thái lượt + Số dư của bạn + Nút Lắc Xúc Xắc */}
        <div className="flex flex-col gap-2.5 pointer-events-auto shrink-0">
          <div className="bg-panel-tactile rounded-2xl px-4 py-3.5 flex items-center justify-between text-slate-900">
            <div className="min-w-0">
              <div className="text-slate-500 font-bold text-[11px] uppercase tracking-widest flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    currentTurnId === currentPlayerId
                      ? 'bg-emerald-500 animate-pulse'
                      : 'bg-amber-400'
                  }`}
                />
                <span className="truncate">
                  {currentTurnName
                    ? currentTurnId === currentPlayerId
                      ? 'Lượt của bạn'
                      : `Lượt: ${currentTurnName}`
                    : 'Đang chờ...'}
                </span>
              </div>
              {waitingForAction && (
                <div className="text-amber-600 text-[11px] font-black mt-1 uppercase tracking-wider animate-pulse flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Chờ hành động
                </div>
              )}
            </div>

            <div className="text-right shrink-0 pl-2">
              <div className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                Số dư
              </div>
              <div className="text-emerald-600 font-display font-black text-3xl leading-none tracking-tight">
                ${myBalance.toLocaleString()}
              </div>
            </div>
          </div>

          {!isSpectator && currentTurnId === currentPlayerId && myBalance < 0 && (
            <button
              onClick={() => {
                if (
                  window.confirm(
                    'Bạn có chắc chắn muốn Tuyên bố Phá sản? Tất cả tài sản của bạn sẽ bị mất trắng.'
                  )
                ) {
                  socketService.declareBankruptcy(testSessionId, currentPlayerId);
                }
              }}
              className="btn-3d-base btn-3d-ruby w-full py-3.5 text-base animate-pulse flex items-center justify-center gap-2"
            >
              <Flame className="w-5 h-5 text-white" /> TUYÊN BỐ PHÁ SẢN
            </button>
          )}

          {isCurrentTurnOffline && (
            <div className="bg-panel-active rounded-2xl p-3 flex flex-col gap-2">
              <div className="text-xs font-extrabold text-amber-900 flex items-center justify-between gap-2">
                <span className="truncate">{currentTurnName || 'Đối thủ'} đang OFFLINE</span>
                <span className="text-[11px] font-black text-amber-700 shrink-0">
                  {offlineSkipRemainingSec > 0 ? `Chờ ${offlineSkipRemainingSec}s` : 'Sẵn sàng'}
                </span>
              </div>
              <button
                onClick={() => socketService.skipOfflineTurn(testSessionId, currentPlayerId)}
                disabled={offlineSkipRemainingSec > 0}
                className="btn-3d-base btn-3d-gold w-full py-2.5 text-xs"
              >
                {offlineSkipRemainingSec > 0
                  ? `BỎ QUA LƯỢT SAU ${offlineSkipRemainingSec}S`
                  : 'BỎ QUA LƯỢT NGƯỜI OFFLINE'}
              </button>
            </div>
          )}

          {!isSpectator && (
            <button
              onClick={handleRollDice}
              disabled={!canRoll || (currentTurnId === currentPlayerId && myBalance < 0)}
              className={`btn-3d-base w-full py-4 text-lg tracking-wider flex items-center justify-center gap-2 ${
                !canRoll || (currentTurnId === currentPlayerId && myBalance < 0)
                  ? 'btn-3d-disabled'
                  : 'btn-3d-emerald'
              }`}
            >
              {currentTurnId !== currentPlayerId ? (
                <>
                  <Clock className="w-5 h-5" /> ĐỢI {currentTurnName ? currentTurnName.toUpperCase() : 'ĐỐI THỦ'}...
                </>
              ) : isRolling ? (
                <>
                  <Dices className="w-5 h-5 text-white animate-spin" /> ĐANG LẮC...
                </>
              ) : waitingForAction ? (
                <>
                  <Clock className="w-5 h-5" /> CHỜ QUYẾT ĐỊNH
                </>
              ) : myBalance < 0 ? (
                <>
                  <AlertTriangle className="w-5 h-5" /> TRẢ NỢ / PHÁ SẢN
                </>
              ) : (
                <>
                  <Dices className="w-6 h-6 text-white" /> LẮC XÚC XẮC
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* ── Utility Roll Modal (Tiền Điện / Nước) ───────────────────────────── */}
      {(utilityRollPending || utilityRollResult) && (
        <div className="absolute inset-0 z-[110] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm pointer-events-auto p-4">
          <div className="bg-modal-tactile rounded-2xl max-w-sm w-full overflow-hidden text-center relative">
            <div className="bg-emerald-600 px-5 py-3.5 border-b-2 border-slate-900 flex items-center justify-center gap-2 text-white font-display font-extrabold text-lg uppercase tracking-wider">
              <Zap className="w-5 h-5 text-amber-300" /> TIỀN ĐIỆN / NƯỚC
            </div>

            <div className="p-6">
              {/* Utility Roll — section riêng */}
              {utilityRollPending && !utilityRollResult && (
                <>
                  <div className="bg-inset-well rounded-xl p-4 mb-5">
                    <div className="text-slate-700 text-sm font-bold">
                      Nhân hệ số: <span className="text-amber-700 font-display font-black text-3xl ml-1">&times;{utilityRollPending.multiplier}</span>
                    </div>
                    <div className="text-slate-500 text-xs mt-1 font-semibold">Tung xúc xắc để xác định tiền phải trả!</div>
                  </div>
                  {currentTurnId === currentPlayerId ? (
                    <button
                      onClick={handleRollUtility}
                      className="btn-3d-base btn-3d-gold w-full py-3.5 text-base flex items-center justify-center gap-2"
                    >
                      <Dices className="w-5 h-5" /> TUNG NGAY
                    </button>
                  ) : (
                    <div className="text-amber-700 italic font-extrabold text-sm animate-pulse mt-2">Đang chờ {currentTurnName} tung xúc xắc...</div>
                  )}
                </>
              )}

              {/* Utility Roll Result */}
              {utilityRollResult && (
                <div className="flex flex-col items-center gap-3">
                  <div className="flex gap-4">
                    <div className="bg-inset-well w-20 h-20 flex items-center justify-center rounded-xl text-amber-700 font-display font-black text-4xl">
                      {utilityRollResult.dice1 || '?'}
                    </div>
                    <div className="bg-inset-well w-20 h-20 flex items-center justify-center rounded-xl text-amber-700 font-display font-black text-4xl">
                      {utilityRollResult.dice2 || '?'}
                    </div>
                  </div>
                  <div className="text-slate-600 text-base font-bold">=&nbsp;{utilityRollResult.total} &times; hệ số</div>
                  <div className="text-red-600 font-display font-black text-3xl">-${utilityRollResult.amount}</div>
                  <div className="text-slate-500 text-xs animate-pulse font-medium">Tự đóng sau 3 giây...</div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Card Modal ────────────────────────────────────────────────────── */}
      {activeCard && (
        <div className="absolute inset-0 z-[100] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-modal-tactile rounded-2xl max-w-sm w-full overflow-hidden text-center relative">
            <div className={`px-5 py-3.5 border-b-2 border-slate-900 font-display font-extrabold text-lg uppercase tracking-wider flex items-center justify-center gap-2 ${activeCard.type === 'CHANCE' ? 'bg-amber-400 text-slate-950' : 'bg-emerald-600 text-white'}`}>
              {activeCard.type === 'CHANCE' ? <><Sparkles className="w-5 h-5 text-slate-950" /> THẺ CƠ HỘI</> : <><Gift className="w-5 h-5 text-white" /> THẺ KHÍ VẬN</>}
            </div>
            <div className="p-6">
              <div className="bg-inset-well p-5 rounded-xl text-base font-extrabold leading-relaxed mb-5 text-slate-800 italic">
                &ldquo;{activeCard.text}&rdquo;
              </div>
              {currentTurnId === currentPlayerId && !isSpectator ? (
                <button onClick={handleAcknowledgeCard} className="btn-3d-base btn-3d-emerald w-full py-3.5 text-base flex items-center justify-center gap-2">
                  <Check className="w-5 h-5" /> ĐÃ HIỂU
                </button>
              ) : (
                <div className="text-slate-500 italic text-sm font-extrabold animate-pulse">Đang chờ {currentTurnName} đọc thẻ...</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Jail Options Modal ────────────────────────────────────────────── */}
      {showJailOptions && currentTurnId && !isSpectator && (
        <div className="absolute inset-0 z-[100] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-modal-tactile rounded-2xl max-w-sm w-full overflow-hidden text-center relative">
            <div className="bg-red-600 px-5 py-3.5 border-b-2 border-slate-900 text-white font-display font-extrabold text-xl uppercase tracking-wide flex items-center justify-center gap-2">
              <ShieldAlert className="w-6 h-6 text-white" /> ĐANG Ở TÙ!
            </div>
            <div className="p-6">
              <div className="text-slate-600 text-xs font-bold mb-5">Bạn muốn thoát tù bằng cách nào?</div>
              <div className="flex flex-col gap-3">
                <button onClick={handlePayJailFine} disabled={currentTurnBalance < 50} className="btn-3d-base btn-3d-emerald w-full py-3.5 text-base flex items-center justify-center gap-2">
                  <Coins className="w-5 h-5 text-white" /> ĐÓNG PHẠT $50
                </button>
                {currentTurnPlayer?.getOutOfJailFreeCards > 0 && (
                  <button onClick={handleUseJailCard} className="btn-3d-base btn-3d-gold w-full py-3.5 text-base flex items-center justify-center gap-2">
                    <Sparkles className="w-5 h-5" /> DÙNG THẺ MIỄN VÀO TÙ
                  </button>
                )}
                <button onClick={handleRollForJail} className="btn-3d-base btn-3d-slate w-full py-3.5 text-base flex items-center justify-center gap-2">
                  <Dices className="w-5 h-5 text-slate-700" /> TUNG XÚC XẮC ĐÔI
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Property Modal ─────────────────────────────────────────────────── */}
      {currentLandedCell && (() => {
        const cell = currentLandedCell;
        const ownerId = currentPropertyOwnerId;
        const details = currentPropertyDetails;
        const ownerName = ownerId ? (players.find(p => p.id === ownerId)?.user?.username || 'Ai đó') : null;
        const isMyLand = ownerId === currentTurnId;
        const isOpponentLand = ownerId !== null && ownerId !== currentTurnId;
        const isForSale = ownerId === null;

        const colorMap: Record<string, string> = {
          BROWN: 'bg-amber-800', LIGHT_BLUE: 'bg-cyan-400', PINK: 'bg-pink-400',
          ORANGE: 'bg-orange-500', RED: 'bg-red-600', YELLOW: 'bg-yellow-400',
          GREEN: 'bg-emerald-600', DARK_BLUE: 'bg-blue-700',
        };
        const colorLabelMap: Record<string, string> = {
          BROWN: 'Nâu', LIGHT_BLUE: 'Xanh Nhạt', PINK: 'Hồng',
          ORANGE: 'Cam', RED: 'Đỏ', YELLOW: 'Vàng',
          GREEN: 'Xanh Lá', DARK_BLUE: 'Xanh Đậm',
        };
        const colorBar = cell.color ? colorMap[cell.color] || 'bg-slate-500' : null;
        const colorLabel = cell.color ? colorLabelMap[cell.color] || cell.color : null;

        const mortgageValue = Math.floor((cell.price || 0) / 2);
        const unmortgageCost = Math.ceil((mortgageValue * 11) / 10);
        const modalOwnerRollCount = myPlayer?.rollCount ?? 0;
        const modalRemainingCooldownRolls =
          details?.isMortgaged && details.mortgagedAtRoll !== null && details.mortgagedAtRoll !== undefined
            ? Math.max(0, 2 - (modalOwnerRollCount - details.mortgagedAtRoll))
            : 0;

        return (
          <div className="absolute inset-0 z-[100] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
            <div className="bg-modal-tactile rounded-2xl max-w-sm w-full overflow-hidden relative">
              {/* Color bar */}
              {colorBar && <div className={`h-4 w-full ${colorBar} border-b-2 border-slate-900`} />}

              <div className="p-6 space-y-4">
                {/* Header */}
                <div>
                  <div className="text-slate-500 font-bold text-xs uppercase tracking-widest mb-1 flex items-center gap-1">
                    {cell.type === 'UTILITY' ? <><Zap className="w-3.5 h-3.5 text-amber-500 inline" /> Công Ty Tiện Ích</> : cell.type === 'RAILROAD' ? <><Train className="w-3.5 h-3.5 text-cyan-600 inline" /> Ga Tàu</> : <><Building2 className="w-3.5 h-3.5 text-emerald-600 inline" /> Khu Đất</>}
                    {colorLabel && <span className="ml-2 text-slate-400">· {colorLabel}</span>}
                  </div>
                  <div className="font-display font-black text-2xl text-amber-600 drop-shadow-sm">{cell.name}</div>
                </div>

                {/* Owner */}
                {ownerName && (
                  <div className={`text-xs font-bold flex items-center gap-1 ${isMyLand ? 'text-emerald-600' : 'text-red-600'}`}>
                    <Home className="w-3.5 h-3.5 inline" />
                    {isMyLand
                      ? (ownerId === currentPlayerId ? 'Đất của bạn' : `Đất của ${ownerName}`)
                      : `Chủ sở hữu: ${ownerName}`}
                  </div>
                )}
                {details?.isMortgaged && (
                  <div className="text-xs font-bold text-red-600 bg-red-100 border border-red-300 rounded-xl px-3 py-1 inline-flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5 text-red-500" /> ĐANG THẾ CHẤP
                  </div>
                )}

                <div className="border-t-2 border-dashed border-[#d6cbb5] pt-3">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">Giá niêm yết</span>
                    <span className="font-display font-black text-emerald-700 text-2xl">${cell.price}</span>
                  </div>

                  <button 
                    onClick={() => setShowPropertyDetails(!showPropertyDetails)}
                    className="w-full py-2 bg-inset-well hover:bg-[#ebe2d0] rounded-xl text-slate-700 text-xs font-bold transition-colors flex justify-center items-center gap-1.5 mb-2 cursor-pointer"
                  >
                    {(showPropertyDetails || (isOpponentLand && rentPaidThisTurn > 0)) ? <><ChevronUp className="w-3.5 h-3.5" /> Ẩn chi tiết</> : <><ChevronDown className="w-3.5 h-3.5" /> Xem bảng giá tô</>}
                  </button>

                  {(showPropertyDetails || (isOpponentLand && rentPaidThisTurn > 0)) && (
                    <div className="space-y-1.5 text-xs bg-inset-well p-3.5 rounded-xl mt-2">
                      {/* PROPERTY rent table */}
                      {cell.type === 'PROPERTY' && (() => {
                        const getRowClass = (val: number | undefined) => {
                          if (isOpponentLand && rentPaidThisTurn > 0 && val === rentPaidThisTurn) {
                            return "flex justify-between bg-red-100 text-red-600 font-bold px-2 py-1 -mx-2 rounded-xl border border-red-300 animate-pulse";
                          }
                          return "flex justify-between text-slate-700";
                        };
                        return (
                          <>
                            <div className={getRowClass(cell.baseRent)}><span className="text-slate-500">Tô gốc</span><span className="font-bold">${cell.baseRent}</span></div>
                            {cell.rentWithColorSet && <div className={getRowClass(cell.rentWithColorSet)}><span className="text-slate-500">Tô bộ màu</span><span className="font-bold text-amber-600">${cell.rentWithColorSet}</span></div>}
                            {cell.rent1House && <div className={getRowClass(cell.rent1House)}><span className="text-slate-500">Tô (1 nhà)</span><span className="font-bold">${cell.rent1House}</span></div>}
                            {cell.rent2Houses && <div className={getRowClass(cell.rent2Houses)}><span className="text-slate-500">Tô (2 nhà)</span><span className="font-bold">${cell.rent2Houses}</span></div>}
                            {cell.rent3Houses && <div className={getRowClass(cell.rent3Houses)}><span className="text-slate-500">Tô (3 nhà)</span><span className="font-bold">${cell.rent3Houses}</span></div>}
                            {cell.rent4Houses && <div className={getRowClass(cell.rent4Houses)}><span className="text-slate-500">Tô (4 nhà)</span><span className="font-bold">${cell.rent4Houses}</span></div>}
                            {cell.rentHotel && <div className={getRowClass(cell.rentHotel)}><span>Tô (Khách sạn)</span><span className="font-bold text-amber-600">${cell.rentHotel}</span></div>}
                            <div className="flex justify-between border-t border-sky-200 pt-1 mt-1"><span className="text-slate-500">Giá xây nhà</span><span className="font-bold text-amber-600">${cell.housePrice || 50}</span></div>
                            <div className="flex justify-between"><span className="text-slate-500">Thế chấp</span><span className="font-bold text-slate-700">${mortgageValue}</span></div>
                          </>
                        );
                      })()}

                      {/* RAILROAD rent table */}
                      {cell.type === 'RAILROAD' && (() => {
                        const getRowClass = (val: number) => {
                          if (isOpponentLand && rentPaidThisTurn > 0 && val === rentPaidThisTurn) {
                            return "flex justify-between bg-red-100 text-red-600 font-bold px-2 py-1 -mx-2 rounded-xl border border-red-300 animate-pulse";
                          }
                          return "flex justify-between text-slate-700";
                        };
                        return (
                          <>
                            <div className={getRowClass(25)}><span className="text-slate-500">Tô (1 ga)</span><span className="font-bold">$25</span></div>
                            <div className={getRowClass(50)}><span className="text-slate-500">Tô (2 ga)</span><span className="font-bold">$50</span></div>
                            <div className={getRowClass(100)}><span className="text-slate-500">Tô (3 ga)</span><span className="font-bold">$100</span></div>
                            <div className={getRowClass(200)}><span>Tô (4 ga)</span><span className="font-bold text-amber-600">$200</span></div>
                            <div className="flex justify-between border-t border-sky-200 pt-1 mt-1"><span className="text-slate-500">Thế chấp</span><span className="font-bold text-slate-700">${mortgageValue}</span></div>
                          </>
                        );
                      })()}

                      {/* UTILITY rent table */}
                      {cell.type === 'UTILITY' && (() => {
                        const getRowClass = (mult: number) => {
                          if (isOpponentLand && (utilityRollPending?.multiplier === mult || utilityRollResult?.total && (utilityRollResult.amount / utilityRollResult.total) === mult)) {
                            return "flex justify-between bg-red-100 text-red-600 font-bold px-2 py-1 -mx-2 rounded-xl border border-red-300 animate-pulse";
                          }
                          return "flex justify-between text-slate-700";
                        };
                        return (
                          <>
                            <div className={getRowClass(4)}><span className="text-slate-500">Tô (1 công ty)</span><span className="font-bold">xúc xắc × 4</span></div>
                            <div className={getRowClass(10)}><span>Tô (2 công ty)</span><span className="font-bold text-amber-600">xúc xắc × 10</span></div>
                            <div className="flex justify-between border-t border-sky-200 pt-1 mt-1"><span className="text-slate-500">Thế chấp</span><span className="font-bold text-slate-700">${mortgageValue}</span></div>
                          </>
                        );
                      })()}
                    </div>
                  )}
                </div>

                {/* HOUSES display for own PROPERTY */}
                {isMyLand && cell.type === 'PROPERTY' && !details?.isMortgaged && (
                  <div className="flex justify-center gap-2 py-1">
                    {[...Array(4)].map((_, i) => (
                      <div key={i} className={`w-5 h-5 rounded-md border ${i < (details?.houses || 0) ? 'bg-emerald-500 border-emerald-400 shadow-md' : 'bg-slate-200 border-slate-300'}`} />
                    ))}
                    <div className={`w-5 h-5 rounded-md border ${(details?.hotels || 0) > 0 ? 'bg-red-500 border-red-400 shadow-md' : 'bg-slate-200 border-slate-300'}`} />
                  </div>
                )}

                {/* Rent paid (opponent's land) */}
                {isOpponentLand && rentPaidThisTurn > 0 && (
                  <div className="bg-red-100 border-2 border-red-400 rounded-2xl p-4 text-center shadow-inner">
                    <div className="text-red-700 text-xs font-bold uppercase tracking-wider mb-1">Tiền tô phải nộp</div>
                    <div className="text-red-600 font-display font-black text-3xl">-${rentPaidThisTurn}</div>
                  </div>
                )}

                {/* === ACTIONS === */}
                {/* For sale */}
                {isForSale && currentTurnId === currentPlayerId && !isSpectator && (
                  <div className="flex gap-3 pt-2">
                    <button onClick={handleSkipProperty} className="btn-3d-base btn-3d-slate flex-1 py-3.5 text-sm">BỎ QUA</button>
                    <button
                      onClick={handleBuyProperty}
                      disabled={currentTurnBalance < (cell.price ?? 0)}
                      className="btn-3d-base btn-3d-emerald flex-1 py-3.5 text-sm flex items-center justify-center gap-1.5"
                    >{currentTurnBalance < (cell.price ?? 0) ? 'KHÔNG ĐỦ TIỀN' : <><ShoppingCart className="w-4 h-4" /> MUA NGAY</>}</button>
                  </div>
                )}
                {isForSale && (currentTurnId !== currentPlayerId || isSpectator) && (
                  <div className="text-slate-500 italic text-center text-xs font-medium">Đang chờ {currentTurnName} quyết định...</div>
                )}

                {/* Own PROPERTY — upgrade/unmortgage */}
                {isMyLand && cell.type === 'PROPERTY' && currentTurnId === currentPlayerId && !isSpectator && (
                  details?.isMortgaged ? (
                    <div className="flex gap-3 pt-2">
                      <button onClick={handleSkipUpgrade} className="btn-3d-base btn-3d-slate flex-1 py-3.5 text-sm">BỎ QUA</button>
                      <button
                        onClick={handleUnmortgageProperty}
                        disabled={currentTurnBalance < unmortgageCost || modalRemainingCooldownRolls > 0}
                        title={
                          modalRemainingCooldownRolls > 0
                            ? `Cần đổ xúc xắc thêm ${modalRemainingCooldownRolls} lần nữa mới có thể chuộc`
                            : `Chuộc lại với giá $${unmortgageCost}`
                        }
                        className="btn-3d-base btn-3d-emerald flex-1 py-3.5 text-sm"
                      >
                        {modalRemainingCooldownRolls > 0
                          ? `CHỜ ${modalRemainingCooldownRolls} LẦN ĐỔ`
                          : `CHUỘC $${unmortgageCost}`}
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-3 pt-2">
                      <button onClick={handleSkipUpgrade} className="btn-3d-base btn-3d-slate flex-1 py-3.5 text-sm">BỎ QUA</button>
                      <button onClick={handleUpgradeProperty} disabled={currentTurnBalance < (cell.housePrice || 50) || (details?.hotels || 0) > 0} className="btn-3d-base btn-3d-gold flex-1 py-3.5 text-sm flex items-center justify-center gap-1 font-bold">
                        {(details?.hotels || 0) > 0 ? 'ĐÃ TỐI ĐA' : currentTurnBalance < (cell.housePrice || 50) ? 'KHÔNG ĐỦ TIỀN' : <><Home className="w-4 h-4 inline" /> XÂY NHÀ</>}
                      </button>
                    </div>
                  )
                )}
                {isMyLand && cell.type === 'PROPERTY' && (currentTurnId !== currentPlayerId || isSpectator) && (
                  <div className="text-slate-500 italic text-center text-xs font-medium">Đang chờ {currentTurnName} quyết định...</div>
                )}

                {/* Own RAILROAD / UTILITY */}
                {isMyLand && ['RAILROAD', 'UTILITY'].includes(cell.type) && currentTurnId === currentPlayerId && !isSpectator && (
                  <button onClick={handleSkipUpgrade} className="btn-3d-base btn-3d-emerald w-full py-3.5 text-sm mt-2">TIẾP TỤC</button>
                )}
                {isMyLand && ['RAILROAD', 'UTILITY'].includes(cell.type) && (currentTurnId !== currentPlayerId || isSpectator) && (
                  <div className="text-slate-500 italic text-center text-xs font-medium">Đang chờ {currentTurnName} tiếp tục...</div>
                )}

                {/* Opponent's land — pay rent */}
                {isOpponentLand && currentTurnId === currentPlayerId && !isSpectator && (
                  <button onClick={handleAcknowledgeRent} className="btn-3d-base btn-3d-ruby w-full py-4 text-base mt-2 flex items-center justify-center gap-2">
                    <Coins className="w-5 h-5 text-white" /> ĐÃ HIỂU, ĐÓNG LƯỢT
                  </button>
                )}
                {isOpponentLand && (currentTurnId !== currentPlayerId || isSpectator) && (
                  <div className="text-slate-500 italic text-center text-xs font-medium">Đang chờ {currentTurnName} trả tiền...</div>
                )}
              </div>
            </div>
          </div>
        );
      })()}


      {rentToast && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-[110] bg-toast-tactile bg-red-600 text-white px-6 py-3 rounded-2xl animate-bounce flex items-center gap-3.5">
          <Coins className="w-7 h-7 text-amber-300" />
          <div>
            <div className="font-display font-black text-lg tracking-wider uppercase leading-tight">Bị thu tô!</div>
            <div className="font-bold text-sm text-red-100">Mất ${rentToast.amount}</div>
          </div>
        </div>
      )}

      {passGoToast && (
        <div className="absolute top-40 left-1/2 -translate-x-1/2 z-[110] bg-toast-tactile bg-emerald-600 text-white px-6 py-3 rounded-2xl animate-bounce flex items-center gap-3.5">
          <Coins className="w-7 h-7 text-amber-300" />
          <div>
            <div className="font-display font-black text-lg tracking-wider uppercase leading-tight">Qua Ô Bắt Đầu!</div>
            <div className="font-bold text-sm text-emerald-100">Nhận $200 thưởng</div>
          </div>
        </div>
      )}

      {actionToasts.length > 0 && (
        <div className="absolute top-5 left-1/2 -translate-x-1/2 z-[120] flex flex-col gap-2 items-center pointer-events-none">
          {actionToasts.map((toast) => (
            <div
              key={toast.id}
              className={`bg-toast-tactile px-4 py-2.5 rounded-xl flex items-center gap-2.5 font-bold text-sm whitespace-nowrap ${
                toast.type === 'success'
                  ? 'bg-emerald-600 text-white'
                  : toast.type === 'warning'
                    ? 'bg-amber-400 text-slate-950'
                    : toast.type === 'error'
                      ? 'bg-red-600 text-white'
                      : 'bg-[#fffdf7] text-slate-900'
              }`}
            >
              <span>
                {toast.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-white" />
                ) : toast.type === 'warning' ? (
                  <AlertTriangle className="w-4 h-4 text-slate-950" />
                ) : toast.type === 'error' ? (
                  <XCircle className="w-4 h-4 text-white" />
                ) : (
                  <Info className="w-4 h-4 text-sky-600" />
                )}
              </span>
              <div>{toast.message}</div>
            </div>
          ))}
        </div>
      )}


      <AuctionModal
        isOpen={isAuctionModalOpen}
        auctionData={auctionData}
        currentPlayerId={currentPlayerId}
        currentTurnId={currentTurnId}
        players={players}
        testSessionId={testSessionId}
        boardData={boardData}
      />

      <GameOverModal isOpen={isGameOver} ranking={rankingData} />
      
      {voteEndData && (
        <VoteEndGameModal
          isOpen={voteEndData.isOpen}
          votes={voteEndData.votes}
          threshold={voteEndData.threshold}
          proposerName={voteEndData.proposerId}
          currentPlayerId={currentPlayerId}
          testSessionId={testSessionId}
          onClose={() => {
            // Đóng modal ngay lập tức (optimistic)
            setVoteEndData(null);
            // Gửi lệnh từ chối về server (server broadcast VOTE_END_CANCELLED cho tất cả)
            socketService.declineEndGame(testSessionId);
          }}
        />
      )}

      {dice3DData && (
        <Dice3DModal
          isOpen={dice3DData.isOpen}
          dice1={dice3DData.dice1}
          dice2={dice3DData.dice2}
          onComplete={handleDice3DComplete}
        />
      )}

      {!isReady && <div className="absolute text-emerald-400 text-xl font-display font-bold animate-pulse">Summoning Monopoly Board...</div>}
    </div>
  );
}
