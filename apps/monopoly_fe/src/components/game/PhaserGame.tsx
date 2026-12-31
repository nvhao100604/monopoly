'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import * as Phaser from 'phaser';
import { gameConfig } from '@/game/config';
import {
  socketService,
  type ActiveNegotiationPayload,
  type BuyoutOfferPayload,
  type CharacterType,
  type ChatMessagePayload,
  type ChatTypingPayload,
  type ItemThrownPayload,
  type TalismanPlacedPayload,
  type TalismanTriggeredPayload,
  type ThrowableItemType,
} from '@/game/services/socket.service';
import PlayerScoreboard from './PlayerScoreboard';
import { AuctionModal } from './AuctionModal';
import { BuyoutNegotiationModal } from './BuyoutNegotiationModal';
import { GameOverModal } from './GameOverModal';
import { VoteEndGameModal } from './VoteEndGameModal';
import { Dice3DModal } from './Dice3DModal';
import { UtilityRollModal } from './UtilityRollModal';
import { Board3DPiecesLayer } from './Board3DPiecesLayer';
import { AnimatedBalance } from './AnimatedBalance';
import { ActivityLogPanel, ActivityLogItem, DrawerTab } from './ActivityLogPanel';
import { FlyingCardModal } from './FlyingCardModal';
import { SettingsModal } from './SettingsModal';
import { TutorialPanel, TutorToggleButton } from './TutorialPanel';
import { useTutorialState } from '@/game/hooks/useTutorialState';
import { useViewportMode } from '@/game/hooks/useViewportMode';
import { apiService } from '@/game/services/api.service';
import { broadcastTabEvent, subscribeTabEvents } from '@/game/utils/tabSync';
import type { ImpactVfx, ProjectileFlight } from './Interaction3DEffects';
import {
  SocialInteractionBar,
  type SocialInteractionMode,
} from './SocialInteractionBar';
import { resolveCardReaction } from '@/game/utils/cardReaction';
import { playMentionTing } from '@/game/utils/chatNotification';
import {
  playItemImpactSound,
  playTalismanSlapSound,
  playTalismanTriggerSound,
} from '@/game/utils/interactionSound';
import {
  Dices,
  Briefcase,
  Lock,
  Home,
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
  X,
  Minimize2,
  Maximize2,
  Wallet,
  Settings,
  MapPin,
  TrainFront,
  Droplets,
  MoreHorizontal,
  Smartphone,
} from 'lucide-react';

export default function PhaserGame({ sessionId, playerId, role = 'PLAYER' }: { sessionId: string; playerId: string, role?: string }) {
  const isSpectator = role === 'SPECTATOR';
  const gameRef = useRef<any>(null);
  const [isReady, setIsReady] = useState(false);
  const [boardData, setBoardData] = useState<any[]>([]);
  const boardDataRef = useRef<any[]>([]);
  useEffect(() => { boardDataRef.current = boardData; }, [boardData]);
  const [myProperties, setMyProperties] = useState<any[]>([]);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const {
    isTutorialOpen,
    autoShowFirstTime,
    closeTutorial,
    toggleTutorial,
    setAutoShowPreference,
  } = useTutorialState({ enableAutoOpenOnFirstVisit: true });
  const [isRolling, setIsRolling] = useState(false);
  const [isPawnAnimating, setIsPawnAnimating] = useState(false);
  const [goFlushSignal, setGoFlushSignal] = useState(0);
  const [players, setPlayers] = useState<any[]>([]);
  const [gameStatus, setGameStatus] = useState<'WAITING' | 'PLAYING' | 'FINISHED'>('WAITING');
  const [currentTurnId, setCurrentTurnId] = useState<string | null>(null);
  const [isTurnTransitioning, setIsTurnTransitioning] = useState<boolean>(false);
  const turnTransitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerTurnTransitionDelay = useCallback((delayMs: number) => {
    if (turnTransitionTimerRef.current) {
      clearTimeout(turnTransitionTimerRef.current);
      turnTransitionTimerRef.current = null;
    }
    if (delayMs <= 0) {
      setIsTurnTransitioning(false);
      return;
    }
    setIsTurnTransitioning(true);
    turnTransitionTimerRef.current = setTimeout(() => {
      setIsTurnTransitioning(false);
      turnTransitionTimerRef.current = null;
    }, delayMs);
  }, []);

  useEffect(() => {
    return () => {
      if (turnTransitionTimerRef.current) {
        clearTimeout(turnTransitionTimerRef.current);
      }
    };
  }, []);

  const [pendingNextTurnId, setPendingNextTurnId] = useState<string | null>(null);

  const [currentLandedCell, setCurrentLandedCell] = useState<any>(null);
  const [isBuyingProperty, setIsBuyingProperty] = useState(false);
  const [isUpgradingProperty, setIsUpgradingProperty] = useState(false);
  const [currentPropertyOwnerId, setCurrentPropertyOwnerId] = useState<string | null>(null);
  const [currentPropertyDetails, setCurrentPropertyDetails] = useState<any>(null);
  const [showPropertyDetails, setShowPropertyDetails] = useState(false);

  const [rentPaidThisTurn, setRentPaidThisTurn] = useState<number>(0);
  const [waitingForAction, setWaitingForAction] = useState(false);
  const [laughBanner, setLaughBanner] = useState<{ id: string; text: string; amount: number } | null>(null);
  const laughTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const triggerLaughBanner = useCallback((text: string, amount: number) => {
    const id = `${Date.now()}-${Math.random()}`;
    setLaughBanner({ id, text, amount });
    if (laughTimerRef.current) clearTimeout(laughTimerRef.current);
    laughTimerRef.current = setTimeout(() => setLaughBanner(null), 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (laughTimerRef.current) clearTimeout(laughTimerRef.current);
    };
  }, []);

  // Ref lưu data từ PLAYER_MOVED để xử lý khi animation xong
  const pendingMoveDataRef = useRef<any>(null);

  // New state for Task 10
  const [activeCard, setActiveCard] = useState<any>(null);
  const [failedCardImgSrc, setFailedCardImgSrc] = useState<string | null>(null);
  useEffect(() => { setFailedCardImgSrc(null); }, [activeCard]);
  const chanceDeckRef = useRef<HTMLDivElement | null>(null);
  const chestDeckRef = useRef<HTMLDivElement | null>(null);
  const [showJailOptions, setShowJailOptions] = useState(false);
  const [taxPopup, setTaxPopup] = useState<{
    title: string;
    amount: number;
    playerName: string;
    isMyTurn: boolean;
    nextTurnId: string | null;
  } | null>(null);
  const [hoveredCell, setHoveredCell] = useState<{ position: number; x: number; y: number } | null>(null);
  const [hoveredAssetPos, setHoveredAssetPos] = useState<number | null>(null);
  const [inspectedCell, setInspectedCell] = useState<any>(null);
  const [isModalMinimized, setIsModalMinimized] = useState(false);

  const [utilityRollPending, setUtilityRollPending] = useState<{ multiplier: number; position: number } | null>(null);
  const [utilityRollResult, setUtilityRollResult] = useState<{
    dice1: number;
    dice2: number;
    total: number;
    multiplier: number;
    amount: number;
    position?: number;
    ownerId?: string | null;
    ownerName?: string | null;
    cellName?: string | null;
  } | null>(null);

  const [isAuctionModalOpen, setIsAuctionModalOpen] = useState(false);
  const [auctionData, setAuctionData] = useState<any>(null);
  const [buyoutOffer, setBuyoutOffer] = useState<BuyoutOfferPayload | null>(null);
  const [activeNegotiation, setActiveNegotiation] =
    useState<ActiveNegotiationPayload | null>(null);

  const [isGameOver, setIsGameOver] = useState(false);
  const [rankingData, setRankingData] = useState<any[]>([]);
  const [voteEndData, setVoteEndData] = useState<{ isOpen: boolean; votes: string[]; threshold: number; proposerId: string } | null>(null);

  const [dice3DData, setDice3DData] = useState<{ isOpen: boolean; dice1: number; dice2: number; moveData: any } | null>(null);
  const dice3DDataRef = useRef<{ isOpen: boolean; dice1: number; dice2: number; moveData: any } | null>(null);
  useEffect(() => { dice3DDataRef.current = dice3DData; }, [dice3DData]);

  // 3D Orbit, Rotation & Responsive Scale state
  const {
    mode: viewportMode,
    width: vpWidth,
    height: vpHeight,
    isMobileLandscape,
    isMobilePortrait,
    isTablet,
  } = useViewportMode();
  const isCompactHud = isMobileLandscape || isMobilePortrait;
  const isShortScreen = isMobileLandscape || vpHeight < 540;
  const isCompactHudRef = useRef<boolean>(isCompactHud);
  useEffect(() => {
    isCompactHudRef.current = isCompactHud;
  }, [isCompactHud]);

  const [portraitDismissed, setPortraitDismissed] = useState<boolean>(false);
  const [isAssetDrawerOpen, setIsAssetDrawerOpen] = useState<boolean>(false);
  const [isCompactRoomMenuOpen, setIsCompactRoomMenuOpen] = useState<boolean>(false);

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
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{ startDist: number; startZoom: number } | null>(null);

  useEffect(() => {
    let nextScale = 0.82;
    if (viewportMode === 'mobile-landscape') {
      const availW = Math.max(240, vpWidth - 340);
      const availH = Math.max(210, vpHeight - 58);
      nextScale = Math.min(0.65, Math.max(0.34, Math.min(availW / 832, availH / 832)));
    } else if (viewportMode === 'mobile-portrait') {
      const availW = Math.max(240, vpWidth - 24);
      const availH = Math.max(240, vpHeight - 210);
      nextScale = Math.min(0.56, Math.max(0.33, Math.min(availW / 832, availH / 832)));
    } else if (viewportMode === 'tablet') {
      if (vpWidth >= vpHeight) {
        const availW = Math.max(320, vpWidth - 480);
        const availH = Math.max(280, vpHeight - 110);
        nextScale = Math.min(0.9, Math.max(0.42, Math.min(availW / 832, availH / 832)));
      } else {
        const availW = Math.max(300, vpWidth - 80);
        const availH = Math.max(300, vpHeight - 230);
        nextScale = Math.min(0.85, Math.max(0.4, Math.min(availW / 832, availH / 832)));
      }
    } else {
      const availW = Math.max(320, vpWidth - 620);
      const availH = Math.max(280, vpHeight - 125);
      nextScale = Math.min(0.92, Math.max(0.42, Math.min(availW / 832, availH / 832)));
    }
    setBoardScale(nextScale);
  }, [viewportMode, vpWidth, vpHeight]);

  useEffect(() => {
    if (viewportMode === 'tablet' && vpHeight < 700) {
      setIsInventoryOpen(false);
    }
    if (!isCompactHud) {
      setIsAssetDrawerOpen(false);
      setIsCompactRoomMenuOpen(false);
    }
  }, [viewportMode, vpHeight, isCompactHud]);

  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const zoomLevelRef = useRef<number>(1);
  useEffect(() => {
    zoomLevelRef.current = zoomLevel;
  }, [zoomLevel]);
  const [showDevTools, setShowDevTools] = useState<boolean>(false);
  const [isInventoryOpen, setIsInventoryOpen] = useState<boolean>(true);
  const [assetFilterTab, setAssetFilterTab] = useState<'all' | 'property' | 'other' | 'mortgaged'>('all');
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

  const handleBoardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (
      target.tagName === 'BUTTON' ||
      target.closest('button') ||
      target.closest('input')
    ) {
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStateRef.current = {
        startDist: Math.max(12, dist),
        startZoom: zoomLevelRef.current,
      };
      setIsDraggingBoard(false);
      return;
    }

    if (activePointersRef.current.size === 1) {
      pinchStateRef.current = null;
      setIsDraggingBoard(true);
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        startX: rotX,
        startZ: rotZ,
      };
    }
  };

  const handleBoardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size >= 2 && pinchStateRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const ratio = dist / pinchStateRef.current.startDist;
      setZoomLevel(clampZoom(pinchStateRef.current.startZoom * ratio));
      return;
    }

    if (!isDraggingBoard || pinchStateRef.current) return;
    const deltaX = e.clientX - dragStartRef.current.x;
    const deltaY = e.clientY - dragStartRef.current.y;

    const newRotZ = dragStartRef.current.startZ + deltaX * 0.45;
    const newRotX = Math.max(0, Math.min(72, dragStartRef.current.startX - deltaY * 0.35));

    setRotZ(newRotZ);
    setRotX(newRotX);
  };

  const handleBoardPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStateRef.current = null;
      setIsDraggingBoard(false);
    }
  };

  const cycleCameraPreset = () => {
    if (rotX === 46 && rotZ === 0) {
      setRotX(50);
      setRotZ(-35);
    } else if (rotX === 50 && rotZ === -35) {
      setRotX(0);
      setRotZ(0);
    } else {
      setRotX(46);
      setRotZ(0);
    }
  };
  const currentCameraPresetLabel =
    rotX === 46 && rotZ === 0
      ? '3D'
      : rotX === 50 && rotZ === -35
        ? 'ISO'
        : rotX === 0 && rotZ === 0
          ? 'TOP'
          : '3D';

  const [liveToast, setLiveToast] = useState<{
    id: string;
    message: string;
    type: 'info' | 'success' | 'warning' | 'error';
  } | null>(null);
  const logStorageKey = `monopoly_logs_${sessionId}`;
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>([]);
  const [isLogOpen, setIsLogOpen] = useState<boolean>(false);
  const [activeDrawerTab, setActiveDrawerTab] = useState<DrawerTab>('chat');
  const [unreadLogCount, setUnreadLogCount] = useState<number>(0);
  const [chatMessages, setChatMessages] = useState<ChatMessagePayload[]>([]);
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);
  const [hasUnreadMention, setHasUnreadMention] = useState<boolean>(false);
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const [speechBubbles, setSpeechBubbles] = useState<Record<string, { id: string; text: string }>>({});

  // Trạng thái tương tác xã hội thời gian thực (Dán bùa theo lượt đối thủ & Ném vật phẩm hồi chiêu 1s)
  const [interactionMode, setInteractionMode] = useState<SocialInteractionMode>('idle');
  const [selectedThrowItem, setSelectedThrowItem] = useState<ThrowableItemType>('slipper');
  const [activeTalismans, setActiveTalismans] = useState<TalismanPlacedPayload[]>([]);
  const activeTalismansRef = useRef<TalismanPlacedPayload[]>([]);
  useEffect(() => {
    activeTalismansRef.current = activeTalismans;
  }, [activeTalismans]);
  const [hasUsedTalismanThisTurn, setHasUsedTalismanThisTurn] = useState<boolean>(false);
  const prevTurnOwnerRef = useRef<string | null>(null);
  const [talismanBursts, setTalismanBursts] = useState<Record<number, number>>({});
  const pendingTalismanTriggerRef = useRef<TalismanTriggeredPayload | null>(null);
  const lastTriggeredMoveKeyRef = useRef<string>('');
  const [activeProjectiles, setActiveProjectiles] = useState<ProjectileFlight[]>([]);
  const [activeImpacts, setActiveImpacts] = useState<ImpactVfx[]>([]);
  const [pawnHits, setPawnHits] = useState<
    Record<string, { tick: number; item: ThrowableItemType }>
  >({});
  const throwCooldownUntilRef = useRef<number>(0);
  const [isThrowCoolingDown, setIsThrowCoolingDown] = useState<boolean>(false);
  const [throwCooldownCycleKey, setThrowCooldownCycleKey] = useState<number>(0);
  const throwCooldownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [interactionFeedback, setInteractionFeedback] = useState<string | null>(null);
  const interactionFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const impactTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const showInteractionFeedback = useCallback((msg: string) => {
    setInteractionFeedback(msg);
    if (interactionFeedbackTimerRef.current) {
      clearTimeout(interactionFeedbackTimerRef.current);
    }
    interactionFeedbackTimerRef.current = setTimeout(() => {
      setInteractionFeedback(null);
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (interactionFeedbackTimerRef.current) {
        clearTimeout(interactionFeedbackTimerRef.current);
      }
      if (throwCooldownTimerRef.current) {
        clearTimeout(throwCooldownTimerRef.current);
      }
      impactTimersRef.current.forEach((t) => clearTimeout(t));
      impactTimersRef.current = [];
    };
  }, []);

  // Hết lượt nào thì mất bùa, sang người chơi mới thì hồi lại lượt dán bùa; tới lượt mình thì tắt chế độ chọn ô bùa
  useEffect(() => {
    if (!currentTurnId) return;
    const prev = prevTurnOwnerRef.current;
    prevTurnOwnerRef.current = currentTurnId;

    if (currentTurnId === playerId) {
      setInteractionMode((m) => (m === 'talisman' ? 'idle' : m));
    }

    if (prev !== null && prev !== currentTurnId) {
      setActiveTalismans([]);
      setTalismanBursts({});
      setHasUsedTalismanThisTurn(false);
    }
  }, [currentTurnId, playerId]);

  const typingTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const speechTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const activeDrawerTabRef = useRef<DrawerTab>(activeDrawerTab);
  useEffect(() => {
    activeDrawerTabRef.current = activeDrawerTab;
  }, [activeDrawerTab]);

  useEffect(() => {
    const typingTimers = typingTimersRef.current;
    const speechTimers = speechTimersRef.current;
    return () => {
      Object.values(typingTimers).forEach((t) => clearTimeout(t));
      Object.values(speechTimers).forEach((t) => clearTimeout(t));
    };
  }, []);

  // Phục hồi nhật ký gần nhất của phòng khi F5
  useEffect(() => {
    try {
      const raw = localStorage.getItem(logStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setActivityLogs(parsed.slice(0, 10));
        }
      }
    } catch {
      // ignore corrupted cache
    }
  }, [logStorageKey]);

  const isLogOpenRef = useRef(isLogOpen);
  useEffect(() => {
    isLogOpenRef.current = isLogOpen;
  }, [isLogOpen]);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pushEventLog = useCallback(
    (
      message: string,
      type: 'info' | 'success' | 'warning' | 'error' = 'info',
      options?: { skipToast?: boolean }
    ) => {
      const id = `${Date.now()}-${Math.random()}`;
      const time = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });

      // 1. Luôn đẩy vào danh sách log (giữ 10 hành động mới nhất) và lưu cache theo phòng
      setActivityLogs((prev) => {
        const next = [{ id, message, type, time }, ...prev].slice(0, 10);
        try {
          localStorage.setItem(logStorageKey, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
      if (!isLogOpenRef.current || activeDrawerTabRef.current !== 'log') {
        setUnreadLogCount((prev) => Math.min(99, prev + 1));
      }

      // 2. Bỏ qua toast nổi cho người chơi đang trực tiếp nhận popup của sự kiện
      if (options?.skipToast) return;

      // 3. Chỉ hiển thị 1 toast đơn tại 1 thời điểm (thay thế mượt, không chồng lớp)
      setLiveToast({ id, message, type });
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => {
        setLiveToast(null);
      }, 3200);
    },
    [logStorageKey]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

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
        socketService.endTurn(testSessionId, next, currentPlayerId);
        setPendingNextTurnId(null);
      }
      broadcastTabEvent({ type: 'GAME_STATE_SYNC', sessionId: testSessionId });
    },
    [pendingNextTurnId, testSessionId, currentPlayerId],
  );

  const handleDice3DComplete = useCallback(() => {
    const activeDice = dice3DDataRef.current ?? dice3DData;
    if (!activeDice) return;
    const data = activeDice.moveData;
    dice3DDataRef.current = null;
    setDice3DData(null);

    if (data.wentToJailByDoubles) {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      pushEventLog(`${playerName} đổ đúp 3 lần liên tiếp — Bị bắt vào tù!`, 'error');
    } else if (data.rolledDoubleToGetOutOfJail) {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      pushEventLog(`${playerName} đổ đôi — Đã ra khỏi tù! Hãy lắc xúc xắc để di chuyển.`, 'success');
    } else if (data.forceStayInJail) {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      pushEventLog(`${playerName} không đổ ra đôi. Ở lại tù!`, 'error');
    } else {
      let total = 0;
      if (data.diceResult && data.diceResult.dice1 !== undefined) {
        total = data.diceResult.dice1 + data.diceResult.dice2;
      } else if (Array.isArray(data.diceResult)) {
        total = data.diceResult[0] + data.diceResult[1];
      }
      if (total > 0) {
        const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
        pushEventLog(`${playerName} đổ được ${total} - Di chuyển ${total} bước`, 'info');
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

    setIsPawnAnimating(true);
    window.dispatchEvent(new CustomEvent('startPlayerMove', { detail: data }));

    if (data.passedGo) {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      pushEventLog(`${playerName} qua ô Bắt Đầu (+$200)`, 'success', { skipToast: true });
    }
  }, [dice3DData, pushEventLog]);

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

  const lastServerSyncAtRef = useRef<number>(0);

  const syncGameStateFromServer = useCallback(async () => {
    try {
      const [bData, data, props] = await Promise.all([
        boardDataRef.current.length > 0
          ? Promise.resolve(boardDataRef.current)
          : apiService.getBoardData(),
        apiService.getGameState(testSessionId),
        apiService.getMyProperties(testSessionId, currentPlayerId),
      ]);

      if (Array.isArray(bData) && bData.length > 0 && boardDataRef.current.length === 0) {
        setBoardData(bData);
      }
      setMyProperties(props || []);

      const nextPlayers = data?.players || [];
      setPlayers(nextPlayers);
      if (data?.gameStatus) {
        setGameStatus(data.gameStatus);
      }
      const turnId = data?.boardState?.currentTurnId || null;
      setCurrentTurnId(turnId);

      // Đồng bộ popup Vote Nghỉ Game
      if (data?.boardState?.endGameVotes && data.boardState.endGameVotes.length > 0) {
        const activePlayers = nextPlayers.filter(
          (p: any) => p.role === 'PLAYER' && !p.isBankrupt,
        ).length;
        const threshold = Math.ceil(activePlayers * 0.75);
        const proposer =
          nextPlayers.find((p: any) => p.id === data.boardState.endGameVotes[0])?.user
            ?.username || 'Ai đó';
        setVoteEndData({
          isOpen: true,
          votes: data.boardState.endGameVotes,
          threshold,
          proposerId: proposer,
        });
      } else {
        setVoteEndData(null);
      }

      // Đồng bộ GAME_OVER
      if (data?.boardState?.state === 'GAME_OVER' && data.matchHistory) {
        try {
          const ranking = JSON.parse(data.matchHistory.ranking);
          setRankingData(ranking);
          setIsGameOver(true);
        } catch (e) {
          console.error('Failed to parse ranking data on sync', e);
        }
        return;
      }

      // Đồng bộ hoặc đóng sạch các popup cũ nếu một tab khác vừa hoàn tất thao tác
      const serverState = data?.boardState?.state || 'WAITING_ROLL';
      if (serverState !== 'WAITING_ROLL' && serverState !== 'GAME_OVER') {
        if (data?.boardState?.pendingActionData) {
          try {
            const actionData = JSON.parse(data.boardState.pendingActionData);
            setPendingNextTurnId(actionData.nextTurnId || null);

            if (serverState === 'WAITING_AUCTION') {
              setAuctionData(actionData);
              setIsAuctionModalOpen(true);
              setBuyoutOffer(null);
              setActiveNegotiation(null);
              setCurrentLandedCell(null);
              setActiveCard(null);
              setTaxPopup(null);
              setUtilityRollPending(null);
              setWaitingForAction(true);
            } else if (serverState === 'WAITING_BUYOUT_OFFER') {
              setBuyoutOffer(actionData as BuyoutOfferPayload);
              setActiveNegotiation(null);
              setCurrentLandedCell(null);
              setWaitingForAction(true);
            } else if (serverState === 'NEGOTIATING_BUYOUT') {
              setBuyoutOffer(null);
              setActiveNegotiation(actionData as ActiveNegotiationPayload);
              setCurrentLandedCell(null);
              setWaitingForAction(true);
            } else if (turnId === currentPlayerId) {
              setIsAuctionModalOpen(false);
              setAuctionData(null);
              setTaxPopup(null);
              setWaitingForAction(true);

              if (actionData.type === 'BUY_PROPERTY') {
                const alreadyOwned = nextPlayers.some((p: any) =>
                  (p.properties || []).some(
                    (pr: any) => pr.position === actionData.position,
                  ),
                );
                if (alreadyOwned) {
                  setCurrentLandedCell(null);
                  setWaitingForAction(false);
                } else {
                  const cell = bData.find((c: any) => c.position === actionData.position);
                  setCurrentLandedCell(cell ?? null);
                  setCurrentPropertyOwnerId(null);
                  setActiveCard(null);
                  setUtilityRollPending(null);
                }
              } else if (actionData.type === 'PAY_RENT') {
                const ownerPlayer = nextPlayers.find(
                  (p: any) => p.id === actionData.ownerId,
                );
                const matchedProp = (ownerPlayer?.properties || []).find(
                  (prop: any) => prop.position === actionData.position,
                );
                const isMortgagedOrFree =
                  !ownerPlayer ||
                  ownerPlayer.isBankrupt ||
                  matchedProp?.isMortgaged ||
                  !(actionData.amount > 0);
                if (isMortgagedOrFree) {
                  setCurrentLandedCell(null);
                  setWaitingForAction(false);
                } else {
                  const cell = bData.find((c: any) => c.position === actionData.position);
                  setCurrentLandedCell(cell ?? null);
                  setCurrentPropertyOwnerId(actionData.ownerId);
                  setCurrentPropertyDetails(
                    matchedProp
                      ? {
                          houses: matchedProp.houses,
                          hotels: matchedProp.hotels,
                          isMortgaged: matchedProp.isMortgaged,
                          mortgagedAtRoll: matchedProp.mortgagedAtRoll ?? null,
                        }
                      : null,
                  );
                  setRentPaidThisTurn(actionData.amount);
                }
              } else if (
                actionData.type === 'UPGRADE_PROPERTY' ||
                actionData.type === 'MORTGAGED_ACK'
              ) {
                const cell = bData.find((c: any) => c.position === actionData.position);
                const ownerPlayer = nextPlayers.find((p: any) =>
                  (p.properties || []).some((pr: any) => pr.position === actionData.position),
                );
                const matchedProp = (ownerPlayer?.properties || []).find(
                  (pr: any) => pr.position === actionData.position,
                );
                setCurrentLandedCell(cell ?? null);
                setCurrentPropertyOwnerId(ownerPlayer?.id ?? null);
                setCurrentPropertyDetails(
                  matchedProp
                    ? {
                        houses: matchedProp.houses,
                        hotels: matchedProp.hotels,
                        isMortgaged: matchedProp.isMortgaged,
                        mortgagedAtRoll: matchedProp.mortgagedAtRoll ?? null,
                      }
                    : null,
                );
                setRentPaidThisTurn(0);
                setActiveCard(null);
                setUtilityRollPending(null);
              } else if (actionData.type === 'TAX_ACK') {
                const cell = bData.find((c: any) => c.position === actionData.position);
                setTaxPopup({
                  title: cell?.name || 'Thuế',
                  amount: actionData.amount ?? cell?.price ?? 0,
                  playerName:
                    nextPlayers.find((p: any) => p.id === currentPlayerId)?.user?.username ||
                    'Bạn',
                  isMyTurn: true,
                  nextTurnId: actionData.nextTurnId ?? null,
                });
                setCurrentLandedCell(null);
                setActiveCard(null);
                setUtilityRollPending(null);
              } else if (actionData.type === 'CARD') {
                setActiveCard(actionData.card);
                setCurrentLandedCell(null);
                setUtilityRollPending(null);
              } else if (actionData.type === 'UTILITY_ROLL') {
                const ownerPlayer = nextPlayers.find(
                  (p: any) => p.id === actionData.ownerId,
                );
                const matchedProp = (ownerPlayer?.properties || []).find(
                  (prop: any) => prop.position === actionData.position,
                );
                if (!ownerPlayer || ownerPlayer.isBankrupt || matchedProp?.isMortgaged) {
                  setUtilityRollPending(null);
                  setWaitingForAction(false);
                } else {
                  setUtilityRollPending({
                    multiplier: actionData.multiplier,
                    position: actionData.position,
                  });
                  setCurrentPropertyOwnerId(actionData.ownerId);
                  setCurrentLandedCell(null);
                }
              }
            } else {
              // Không phải lượt hành động của mình -> xóa mọi modal khóa lượt cá nhân
              setWaitingForAction(false);
              setShowJailOptions(false);
              setTaxPopup(null);
            }
          } catch (e) {
            console.error('Lỗi parse pendingActionData', e);
          }
        }
      } else {
        // Server đang ở WAITING_ROLL -> dọn sạch mọi popup tồn đọng ở tab phụ
        setIsAuctionModalOpen(false);
        setAuctionData(null);
        setCurrentLandedCell(null);
        setCurrentPropertyOwnerId(null);
        setCurrentPropertyDetails(null);
        setRentPaidThisTurn(0);
        setActiveCard(null);
        setTaxPopup(null);
        setUtilityRollPending(null);
        setUtilityRollResult(null);

        const active = nextPlayers.find((p: any) => p.id === turnId);
        if (turnId === currentPlayerId && active && active.jailTurns > 0) {
          setShowJailOptions(true);
          setWaitingForAction(true);
        } else {
          setShowJailOptions(false);
          setWaitingForAction(false);
        }
      }
    } catch (err) {
      console.warn('syncGameStateFromServer failed:', err);
    }
  }, [testSessionId, currentPlayerId]);

  useEffect(() => {
    if (typeof window === 'undefined') return; // chỉ chạy phía client

    const syncAuxRealtimeBuffers = () => {
      void socketService.fetchChatHistory(testSessionId).then((history) => {
        if (history.length > 0) setChatMessages(history);
      });
      void socketService.fetchActiveTalismans(testSessionId).then((state) => {
        const now = Date.now();
        const valid = state.talismans.filter((t) => t.expiresAt > now);
        setActiveTalismans(valid);
        setHasUsedTalismanThisTurn(
          state.usedPlayerIds.includes(currentPlayerId) ||
            valid.some((t) => t.playerId === currentPlayerId),
        );
      });
    };

    const triggerThrottledResync = () => {
      const now = Date.now();
      if (now - lastServerSyncAtRef.current < 600) return;
      lastServerSyncAtRef.current = now;
      void syncGameStateFromServer();
      syncAuxRealtimeBuffers();
    };

    socketService.connect();
    socketService.joinRoom(testSessionId, currentPlayerId);
    lastServerSyncAtRef.current = Date.now();
    void syncGameStateFromServer();
    syncAuxRealtimeBuffers();

    const handleSocketConnected = () => {
      setIsRolling(false);
      setIsBuyingProperty(false);
      setIsUpgradingProperty(false);
      socketService.joinRoom(testSessionId, currentPlayerId, role);
      lastServerSyncAtRef.current = Date.now();
      void syncGameStateFromServer();
      syncAuxRealtimeBuffers();
    };
    const handleSocketDisconnected = () => {
      setIsRolling(false);
      setIsBuyingProperty(false);
      setIsUpgradingProperty(false);
      pushEventLog(
        'Mất kết nối máy chủ (có thể đang cập nhật). Đang tự động kết nối lại...',
        'warning',
      );
    };
    socketService.on('SOCKET_CONNECTED', handleSocketConnected);
    socketService.on('SOCKET_DISCONNECTED', handleSocketDisconnected);

    // Khi người chơi mở 2 tab cùng lúc rồi chuyển qua lại giữa các tab, tự đồng bộ lại toàn bộ state
    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      triggerThrottledResync();
    };
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    // Đồng bộ tức thì khi tab bên cạnh thực hiện hành động hoặc cập nhật nhật ký
    const unsubscribeTab = subscribeTabEvents((event) => {
      if (
        event.type === 'GAME_STATE_SYNC' &&
        event.sessionId === testSessionId
      ) {
        triggerThrottledResync();
      }
    });

    const handleLogStorageSync = (e: StorageEvent) => {
      if (e.key === logStorageKey && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) {
            setActivityLogs(parsed.slice(0, 10));
          }
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('storage', handleLogStorageSync);

    return () => {
      socketService.off('SOCKET_CONNECTED', handleSocketConnected);
      socketService.off('SOCKET_DISCONNECTED', handleSocketDisconnected);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('storage', handleLogStorageSync);
      unsubscribeTab();
      socketService.disconnect();
    };
  }, [testSessionId, currentPlayerId, role, logStorageKey, syncGameStateFromServer, pushEventLog]);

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
      const extraBalances = new Map<string, number>();
      if (Array.isArray(data.updatedBalances)) {
        data.updatedBalances.forEach((entry: { playerId: string; balance: number }) => {
          if (entry?.playerId && typeof entry.balance === 'number') {
            extraBalances.set(entry.playerId, entry.balance);
          }
        });
      }
      setPlayers(prev => prev.map(p => {
        if (p.id === data.playerId) {
          return {
            ...p,
            position: data.newPosition,
            balance: data.balance,
            jailTurns: data.jailTurns,
            ...(data.rollCount !== undefined ? { rollCount: data.rollCount } : {}),
            ...(data.getOutOfJailFreeCards !== undefined ? { getOutOfJailFreeCards: data.getOutOfJailFreeCards } : {}),
          };
        }
        if (extraBalances.has(p.id)) {
          return { ...p, balance: extraBalances.get(p.id)! };
        }
        return p;
      }));

      // Lưu data vào ref — sẽ xử lý modal ô đất khi animation xong
      pendingMoveDataRef.current = data;

      // Nếu là di chuyển/xử lý do thẻ bài thì đóng ngay Card Modal (kể cả khi tab đang ở nền)
      if (data.isCardEffect) {
        setActiveCard(null);
      }

      // Tab đang ở nền: bỏ qua Dice3DModal và animation nhảy từng ô, đồng bộ thẳng vị trí cuối
      if (typeof document !== 'undefined' && document.hidden) {
        setIsRolling(false);
        setIsPawnAnimating(false);
        dice3DDataRef.current = null;
        setDice3DData(null);
        window.dispatchEvent(
          new CustomEvent('startPlayerMove', { detail: { ...data, skipAnimation: true } }),
        );
        return;
      }

      // Nếu là di chuyển do thẻ bài hoặc không có xúc xắc thì không chạy animation xúc xắc
      if (data.isCardEffect || (!data.diceResult && !data.forceStayInJail)) {
        setIsPawnAnimating(true);
        window.dispatchEvent(new CustomEvent('startPlayerMove', { detail: data }));
        if (data.passedGo) {
          const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
          pushEventLog(`${playerName} qua ô Bắt Đầu (+$200)`, 'success', { skipToast: true });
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
      const cell = boardDataRef.current.find(c => c.position === data.position);
      const cellName = cell?.name || 'Khu Đất';
      const priceText = cell?.price ? ` (-$${cell.price.toLocaleString()})` : '';
      pushEventLog(`${playerName} đã mua ${cellName}${priceText}`, 'success', {
        skipToast: data.playerId === currentPlayerId,
      });

      setPlayers(prev => prev.map(p => {
        if (p.id !== data.playerId) return p;
        const existingProps = p.properties || [];
        const alreadyHas = existingProps.some((pr: any) => pr.position === data.position);
        return {
          ...p,
          balance: data.newBalance,
          properties: alreadyHas
            ? existingProps
            : [...existingProps, { position: data.position, houses: 0, hotels: 0, isMortgaged: false }],
        };
      }));
      // If I bought it (including from another open tab), add to my properties without duplicating
      if (data.playerId === currentPlayerId) {
        setMyProperties(prev =>
          prev.some((pr) => pr.position === data.position)
            ? prev
            : [...prev, { position: data.position, houses: 0, hotels: 0, isMortgaged: false }],
        );
      }
      // Đóng ngay modal mua đất tại vị trí vừa mua trên mọi màn hình (cả người mua lẫn đối thủ)
      setIsBuyingProperty(false);
      setCurrentLandedCell((prev: any) =>
        prev?.position === data.position ? null : prev,
      );
    };

    const handlePropertyUpgraded = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      const cell = boardDataRef.current.find(c => c.position === data.position);
      const cellName = cell?.name || 'Khu Đất';
      const upgradeCost = cell?.housePrice || 50;
      const levelLabel = data.propertyDetails?.hotels > 0 ? 'lên Khách sạn' : `(${data.propertyDetails?.houses ?? ''} nhà)`.trim();
      pushEventLog(`${playerName} đã nâng cấp ${cellName} ${levelLabel} (-$${upgradeCost.toLocaleString()})`, 'success', {
        skipToast: data.playerId === currentPlayerId,
      });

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
      // Đóng ngay modal xây nhà sau khi đã nâng cấp 1 nhà trong lượt (tránh xây liên tục)
      setIsUpgradingProperty(false);
      setCurrentLandedCell((prev: any) =>
        prev?.position === data.position ? null : prev,
      );
    };

    const handleJailFinePaid = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      pushEventLog(`${playerName} đã đóng phạt ra tù (-$50)`, 'info', {
        skipToast: data.playerId === currentPlayerId,
      });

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
      const amount = Number(data.rentAmount ?? 0);
      const amountStr = amount > 0 ? amount.toLocaleString() : '';
      if (data.ownerId === currentPlayerId) {
        pushEventLog(`${payerName} đã nộp tô cho bạn${amountStr ? ` (+$${amountStr})` : ''}`, 'success', {
          skipToast: true,
        });
        if (amount > 0) {
          triggerLaughBanner(`${payerName} nộp tô cho bạn`, amount);
        }
      } else {
        pushEventLog(`${payerName} đã nộp tô cho ${ownerName}${amountStr ? ` (-$${amountStr})` : ''}`, 'error', {
          skipToast: data.payerId === currentPlayerId,
        });
      }

      // Cập nhật balance cả người trả lẫn người nhận
      setPlayers(prev => prev.map(p => {
        if (p.id === data.payerId) return { ...p, balance: data.payerNewBalance };
        if (p.id === data.ownerId) return { ...p, balance: data.ownerNewBalance };
        return p;
      }));
      // Dùng nextTurnId từ server — nếu có buyoutOffer thì giữ lượt chờ quyết định mua lại
      setCurrentLandedCell(null);
      setCurrentPropertyOwnerId(null);
      setCurrentPropertyDetails(null);
      setRentPaidThisTurn(0);

      if (data.buyoutOffer) {
        setBuyoutOffer(data.buyoutOffer as BuyoutOfferPayload);
        setWaitingForAction(true);
        return;
      }

      setWaitingForAction(false);
      
      if (data.nextTurnId) {
        if (data.talismansCleared) {
        setActiveTalismans([]);
        setTalismanBursts({});
        setHasUsedTalismanThisTurn(false);
      }

      setCurrentTurnId(data.nextTurnId);
      setIsPawnAnimating(false);
        if (data.payerId === currentPlayerId) {
          socketService.endTurn(testSessionId, data.nextTurnId, currentPlayerId);
        }
      }
    };

    const handleUtilityRentResolved = (data: any) => {
      const payerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      const ownerName = playersRef.current.find(p => p.id === data.ownerId)?.user?.username || 'Ai đó';
      
      if (data.ownerId === currentPlayerId) {
        pushEventLog(`${payerName} đã trả tiền dịch vụ cho bạn (+$${Number(data.rentAmount).toLocaleString()})`, 'success', {
          skipToast: true,
        });
        if (Number(data.rentAmount) > 0) {
          triggerLaughBanner(`${payerName} trả tiền dịch vụ cho bạn`, Number(data.rentAmount));
        }
      } else {
        pushEventLog(`${payerName} đã trả tiền dịch vụ cho ${ownerName} (-$${Number(data.rentAmount).toLocaleString()})`, 'error', {
          skipToast: data.playerId === currentPlayerId,
        });
      }

      // Cập nhật balance cho cả người trả tiền lẫn chủ công ty tiện ích (tránh lệch balance rồi nhảy bù ở lượt sau)
      setPlayers(prev => prev.map(p => {
        if (p.id === data.playerId) return { ...p, balance: data.newBalance };
        if (p.id === data.ownerId) {
          const nextOwnerBal =
            typeof data.ownerNewBalance === 'number'
              ? data.ownerNewBalance
              : (p.balance ?? 0) + Number(data.rentAmount ?? 0);
          return { ...p, balance: nextOwnerBal };
        }
        return p;
      }));
      // Hiển thị kết quả tung xúc xắc 3D trong UtilityRollModal kèm tên công ty & chủ sở hữu
      const utilityCellName =
        boardDataRef.current.find((c) => c.position === data.position)?.name || null;
      setUtilityRollResult({
        dice1: data.utilityDice.dice1,
        dice2: data.utilityDice.dice2,
        total: data.utilityDice.total,
        multiplier: data.multiplier ?? (data.utilityDice.total ? Math.round(data.rentAmount / data.utilityDice.total) : 4),
        amount: data.rentAmount,
        position: data.position,
        ownerId: data.ownerId ?? null,
        ownerName,
        cellName: utilityCellName,
      });
      setUtilityRollPending(null);
    };

    const handlePropertyMortgaged = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      const cellName = boardDataRef.current.find(c => c.position === data.position)?.name || 'Khu Đất';
      
      const mVal = Number(data.mortgageValue ?? 0);
      const mValText = mVal > 0 ? ` (+$${mVal.toLocaleString()})` : '';
      if (data.playerId !== currentPlayerId) {
        pushEventLog(`${playerName} đã thế chấp ${cellName}${mValText}`, 'warning');
      } else {
        pushEventLog(`Bạn đã thế chấp ${cellName}${mValText}`, 'success', {
          skipToast: true,
        });
      }

      const mortgagedAtRoll = data.mortgagedAtRoll ?? null;
      setPlayers(prev => prev.map(p => p.id === data.playerId ? {
        ...p,
        balance: data.newBalance,
        properties: (p.properties || []).map((prop: any) =>
          prop.position === data.position
            ? { ...prop, isMortgaged: true, mortgagedAtRoll, houses: 0, hotels: 0 }
            : prop
        )
      } : p));
      if (data.playerId === currentPlayerId) {
        setMyProperties(prev =>
          prev.map(prop =>
            prop.position === data.position
              ? { ...prop, isMortgaged: true, mortgagedAtRoll, houses: 0, hotels: 0 }
              : prop
          )
        );
      }
      setCurrentPropertyDetails((prev: any) =>
        prev ? { ...prev, isMortgaged: true, mortgagedAtRoll, houses: 0, hotels: 0 } : prev
      );
    };

    const handlePropertyUnmortgaged = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      const cell = boardDataRef.current.find(c => c.position === data.position);
      const cellName = cell?.name || 'Khu Đất';
      const unmortgageCost = cell?.price
        ? Math.ceil((Math.floor(cell.price / 2) * 11) / 10)
        : 0;
      const costText = unmortgageCost > 0 ? ` (-$${unmortgageCost.toLocaleString()})` : '';
      pushEventLog(`${playerName} đã chuộc lại ${cellName}${costText}`, 'info', {
        skipToast: data.playerId === currentPlayerId,
      });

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
      pushEventLog(`${playerName} vừa dùng thẻ ra tù!`, 'info', {
        skipToast: data.playerId === currentPlayerId,
      });

      setPlayers(prev => prev.map(p => p.id === data.playerId ? { ...p, getOutOfJailFreeCards: data.getOutOfJailFreeCards, jailTurns: 0 } : p));
      setShowJailOptions(false);
      setWaitingForAction(false);
      setPendingNextTurnId(null);
      setCurrentLandedCell(null);
    };

    const handleGameReset = () => { 
      setIsPawnAnimating(false);
      setActivityLogs([]);
      setUnreadLogCount(0);
      setChatMessages([]);
      setUnreadChatCount(0);
      setHasUnreadMention(false);
      setTypingUsers({});
      setSpeechBubbles({});
      setActiveTalismans([]);
      setHasUsedTalismanThisTurn(false);
      prevTurnOwnerRef.current = null;
      pendingTalismanTriggerRef.current = null;
      setTalismanBursts({});
      setActiveProjectiles([]);
      setActiveImpacts([]);
      setPawnHits({});
      setIsThrowCoolingDown(false);
      setInteractionMode('idle');
      try {
        localStorage.removeItem(logStorageKey);
      } catch {
        // ignore
      }
      // Re-fetch React state
      import('@/game/services/api.service').then(({ apiService }) => {
        apiService.getGameState(testSessionId).then(data => {
          setPlayers(data.players || []);
          setGameStatus(data.gameStatus ?? 'WAITING');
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
      localStorage.removeItem('monopoly_active_session');
      sessionStorage.removeItem('monopoly_session');
      try {
        localStorage.removeItem(logStorageKey);
      } catch {
        // ignore
      }
      alert('Phòng đã bị xóa bởi một người chơi khác!');
      window.location.href = '/lobby';
    };

    const handlePlayerJoined = () => {
      import('@/game/services/api.service').then(({ apiService }) => {
        apiService.getGameState(testSessionId).then(data => {
          setPlayers(data.players || []);
          if (data.gameStatus) setGameStatus(data.gameStatus);
          setCurrentTurnId(data.boardState?.currentTurnId || null);
        });
      });
    };

    const handlePlayerReadyUpdated = (data: {
      playerId: string;
      isReady: boolean;
      readyCount: number;
      totalPlayers: number;
    }) => {
      if (!data?.playerId) return;
      setPlayers((prev) =>
        prev.map((p) =>
          p.id === data.playerId ? { ...p, isReady: data.isReady } : p,
        ),
      );
      const pName =
        playersRef.current.find((p) => p.id === data.playerId)?.user?.username ||
        'Người chơi';
      pushEventLog(
        data.isReady
          ? `${pName} đã Sẵn sàng (${data.readyCount}/${data.totalPlayers})`
          : `${pName} hủy Sẵn sàng (${data.readyCount}/${data.totalPlayers})`,
        'info',
        { skipToast: data.playerId === currentPlayerId },
      );
    };

    const handleGameStarted = (data: {
      gameStatus?: 'PLAYING';
      players?: any[];
      currentTurnId?: string | null;
      transitionDelayMs?: number;
    }) => {
      setGameStatus('PLAYING');
      if (Array.isArray(data.players)) {
        setPlayers(data.players);
      }
      const firstId = data.currentTurnId ?? null;
      setCurrentTurnId(firstId);
      setWaitingForAction(false);
      setIsRolling(false);
      setIsPawnAnimating(false);
      triggerTurnTransitionDelay(data.transitionDelayMs ?? 1200);

      const orderedNames = (data.players || [])
        .filter((p) => p.role === 'PLAYER' && !p.isBankrupt)
        .map((p) => p.user?.username || 'Ai đó');
      const firstName =
        (data.players || []).find((p) => p.id === firstId)?.user?.username ||
        orderedNames[0] ||
        'Người chơi 1';
      pushEventLog(
        `Đã trộn lượt! Thứ tự: ${orderedNames.join(' → ')} · Lượt đầu: ${firstName}!`,
        'success',
      );
    };

    const handlePlayerCharacterUpdated = (data: {
      playerId: string;
      characterType: CharacterType;
    }) => {
      if (!data?.playerId || !data?.characterType) return;
      setPlayers((prev) =>
        prev.map((p) =>
          p.id === data.playerId
            ? { ...p, characterType: data.characterType }
            : p,
        ),
      );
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

      if (data.talismansCleared) {
        setActiveTalismans([]);
        setTalismanBursts({});
        setHasUsedTalismanThisTurn(false);
      }

      setCurrentTurnId(data.nextTurnId);
      setIsPawnAnimating(false);
      setIsBuyingProperty(false);
      setIsUpgradingProperty(false);
      if (typeof data.transitionDelayMs === 'number') {
        if (data.transitionDelayMs > 0) {
          triggerTurnTransitionDelay(data.transitionDelayMs);
        }
      } else if (data.nextTurnId && data.nextTurnId === currentPlayerId) {
        triggerTurnTransitionDelay(400);
      }
      if (data.skippedOfflinePlayerId) {
        const skippedName =
          playersRef.current.find(p => p.id === data.skippedOfflinePlayerId)?.user?.username || 'Người chơi';
        pushEventLog(`Đã bỏ qua lượt của ${skippedName} (OFFLINE).`, 'info');
      }
      setCurrentLandedCell(null);
      setCurrentPropertyOwnerId(null);
      setCurrentPropertyDetails(null);
      setRentPaidThisTurn(0);
      setActiveCard(null);
      setTaxPopup(null);
      setUtilityRollPending(null);
      setUtilityRollResult(null);

      // Nếu người chơi sắp tới lượt đang ở tù, mở luôn modal ở đây (chỉ cho chính người đó khi jailTurns > 0)
      const nextPlayer = playersRef.current.find(p => p.id === data.nextTurnId);
      if (data.nextTurnId === currentPlayerId && nextPlayer && nextPlayer.jailTurns > 0) {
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
        pushEventLog(`${winnerName} trúng đấu giá ${cellName} (-$${Number(data.finalPrice).toLocaleString()})`, 'success');
        
        setPlayers(prev => prev.map(p => {
          if (p.id !== data.winnerId) return p;
          const existingProps = p.properties || [];
          const alreadyHas = existingProps.some((pr: any) => pr.position === data.position);
          return {
            ...p,
            balance: p.balance - data.finalPrice,
            properties: alreadyHas
              ? existingProps
              : [...existingProps, { position: data.position, houses: 0, hotels: 0, isMortgaged: false }],
          };
        }));
        if (data.winnerId === currentPlayerId) {
          setMyProperties(prev =>
            prev.some((pr) => pr.position === data.position)
              ? prev
              : [...prev, { position: data.position, houses: 0, hotels: 0, isMortgaged: false }],
          );
        }
      } else if (data.cancelledByOfflinePlayerId) {
        const offlineName =
          playersRef.current.find((p) => p.id === data.cancelledByOfflinePlayerId)?.user?.username ||
          'Một người chơi';
        pushEventLog(`Phiên đấu giá đã bị hủy do ${offlineName} mất kết nối.`, 'warning');
        setWaitingForAction(false);
        return;
      } else {
        pushEventLog('Phiên đấu giá kết thúc, không ai mua.', 'info');
      }

      setPendingNextTurnId(data.nextTurnId);
      commitTurn(data.nextTurnId);
    };

    const handlePlayerBankrupt = (data: any) => {
      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      pushEventLog(`${playerName} ĐÃ PHÁ SẢN!`, 'error');
      setPlayers(prev => prev.map(p => p.id === data.playerId ? { ...p, isBankrupt: true } : p));
      
      // Clear their properties locally
      setPlayers(prev => prev.map(p => p.id === data.playerId ? { ...p, properties: [] } : p));
    };

    const handlePlayerLeft = (data: any) => {
      if (data.playerId === currentPlayerId) {
        sessionStorage.removeItem('monopoly_session');
        try {
          const activeRaw = localStorage.getItem('monopoly_active_session');
          if (activeRaw) {
            const parsed = JSON.parse(activeRaw);
            if (parsed?.sessionId === testSessionId) {
              localStorage.removeItem('monopoly_active_session');
            }
          }
        } catch {
          localStorage.removeItem('monopoly_active_session');
        }
        window.location.href = '/lobby';
        return;
      }

      const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
      pushEventLog(`${playerName} đã rời phòng.`, 'warning');
      if (data.removed) {
        setPlayers(prev => prev.filter(p => p.id !== data.playerId));
      }
      if (data.nextTurnId) {
        if (data.talismansCleared) {
        setActiveTalismans([]);
        setTalismanBursts({});
        setHasUsedTalismanThisTurn(false);
      }

      setCurrentTurnId(data.nextTurnId);
      setIsPawnAnimating(false);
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
          pushEventLog(`${playerName} vừa mất kết nối (OFFLINE).`, 'warning');
        } else if (playerName && data.connectionStatus === 'ONLINE') {
          pushEventLog(`${playerName} đã kết nối lại.`, 'info');
        }
      }
    };

    const handleSkipTurnError = (msg: string) => {
      pushEventLog(msg, 'error');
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
      pushEventLog('Đề xuất nghỉ game đã bị từ chối. Trò chơi vẫn tiếp tục!', 'info');
    };

    const handleGameOver = (data: any) => {
      setRankingData(data.ranking);
      setIsGameOver(true);
      setVoteEndData(null); // Close voting modal if open
    };

    const handleRollError = (msg: string) => {
      setIsRolling(false);
      setIsPawnAnimating(false);
      pushEventLog(`Lỗi tung xúc xắc: ${msg}`, 'error');
      // Đồng bộ lại state thực tế từ server để tránh lệch lượt giữa Client và Backend
      import('@/game/services/api.service').then(({ apiService }) => {
        apiService.getGameState(testSessionId).then((stateData) => {
          if (stateData?.players) setPlayers(stateData.players);
          if (stateData?.boardState) {
            setCurrentTurnId(stateData.boardState.currentTurnId || null);
            if (stateData.boardState.state === 'WAITING_ROLL') {
              setWaitingForAction(false);
            }
          }
        }).catch(() => {});
      });
    };

    const handleChatMessage = (msg: ChatMessagePayload) => {
      if (!msg?.id) return;
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg].slice(-50);
      });

      if (msg.playerId !== currentPlayerId) {
        const isMentioningMe =
          Array.isArray(msg.mentions) &&
          (msg.mentions.includes(currentPlayerId) || msg.mentions.includes('ALL'));

        if (isMentioningMe) {
          playMentionTing();
        }

        if (isCompactHudRef.current) {
          // Trên điện thoại màn hình thấp, không tự bung ngăn kéo Chat che bàn cờ — chỉ báo badge + âm ting + bong bóng 3D
          if (!isLogOpenRef.current || activeDrawerTabRef.current !== 'chat') {
            setUnreadChatCount((prev) => prev + 1);
            if (isMentioningMe) {
              setHasUnreadMention(true);
            }
          }
        } else {
          // Tự động mở panel góc dưới trái trên Desktop & Tablet, chuyển sang tab Chat và reset số tin chưa đọc
          setIsLogOpen(true);
          setActiveDrawerTab('chat');
          setUnreadChatCount(0);
          setHasUnreadMention(false);
        }
      }

      // Hiển thị bong bóng thoại 3D trên đầu nhân vật (tự ẩn sau 4s, reset timer nếu nhắn tiếp)
      setSpeechBubbles((prev) => ({
        ...prev,
        [msg.playerId]: { id: msg.id, text: msg.text },
      }));
      if (speechTimersRef.current[msg.playerId]) {
        clearTimeout(speechTimersRef.current[msg.playerId]);
      }
      speechTimersRef.current[msg.playerId] = setTimeout(() => {
        setSpeechBubbles((prev) => {
          const next = { ...prev };
          if (next[msg.playerId]?.id === msg.id) {
            delete next[msg.playerId];
          }
          return next;
        });
        delete speechTimersRef.current[msg.playerId];
      }, 4000);
    };

    const handleChatTyping = (payload: ChatTypingPayload) => {
      if (!payload?.playerId || payload.playerId === currentPlayerId) return;
      const pid = payload.playerId;

      if (typingTimersRef.current[pid]) {
        clearTimeout(typingTimersRef.current[pid]);
        delete typingTimersRef.current[pid];
      }

      if (!payload.isTyping) {
        setTypingUsers((prev) => {
          if (!(pid in prev)) return prev;
          const next = { ...prev };
          delete next[pid];
          return next;
        });
        return;
      }

      setTypingUsers((prev) => ({
        ...prev,
        [pid]: payload.username || 'Ai đó',
      }));

      // Tự ẩn sau 3 giây nếu không có cập nhật mới
      typingTimersRef.current[pid] = setTimeout(() => {
        setTypingUsers((prev) => {
          if (!(pid in prev)) return prev;
          const next = { ...prev };
          delete next[pid];
          return next;
        });
        delete typingTimersRef.current[pid];
      }, 3000);
    };

    const handleTalismanPlaced = (data: TalismanPlacedPayload) => {
      if (!data?.id) return;
      const now = Date.now();
      setActiveTalismans((prev) => [
        ...prev.filter(
          (t) => t.playerId !== data.playerId && t.expiresAt > now,
        ),
        data,
      ]);
      if (data.playerId === currentPlayerId) {
        setHasUsedTalismanThisTurn(true);
      }
      playTalismanSlapSound();
    };

    const handleItemThrown = (data: ItemThrownPayload) => {
      if (!data?.id || !data.fromPlayerId || !data.targetPlayerId) return;
      setActiveProjectiles((prev) => {
        if (prev.some((f) => f.id === data.id)) return prev;
        // Giới hạn tối đa 6 vật phẩm bay đồng thời để mượt trên mọi máy
        return [
          ...prev,
          {
            id: data.id,
            fromPlayerId: data.fromPlayerId,
            targetPlayerId: data.targetPlayerId,
            item: data.item,
          },
        ].slice(-6);
      });
    };

    const handleTalismanTriggered = (data: TalismanTriggeredPayload) => {
      if (
        !data ||
        typeof data.tilePosition !== 'number' ||
        !Array.isArray(data.ownerUsernames) ||
        data.ownerUsernames.length === 0
      ) {
        return;
      }
      // Nếu quân cờ vẫn đang lắc xúc xắc hoặc nhảy từng ô trên tab hiện tại, giữ lại chờ lúc đáp đúng ô mới phát nổ
      const isMoveInFlight =
        typeof document !== 'undefined' &&
        !document.hidden &&
        (Boolean(dice3DDataRef.current?.isOpen) ||
          Boolean(pendingMoveDataRef.current));

      if (isMoveInFlight) {
        pendingTalismanTriggerRef.current = data;
        return;
      }

      setTalismanBursts((prev) => ({
        ...prev,
        [data.tilePosition]: (prev[data.tilePosition] || 0) + 1,
      }));
      playTalismanTriggerSound();
      const ownersLabel = data.ownerUsernames.join(', ');
      const toastId = `${Date.now()}-${Math.random()}`;
      setLiveToast({
        id: toastId,
        message: `Bùa của ${ownersLabel} linh nghiệm lên ${data.victimUsername || 'đối thủ'} rồi!`,
        type: 'warning',
      });
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => {
        setLiveToast(null);
      }, 3200);
    };

    const handleBuyoutOfferAvailable = (offer: BuyoutOfferPayload) => {
      if (!offer) return;
      setBuyoutOffer(offer);
      setActiveNegotiation(null);
      setCurrentLandedCell(null);
      setWaitingForAction(true);
    };

    const handleBuyoutNegotiationUpdated = (
      negotiation: ActiveNegotiationPayload,
    ) => {
      if (!negotiation) return;
      setBuyoutOffer(null);
      setActiveNegotiation(negotiation);
      setCurrentLandedCell(null);
      setWaitingForAction(true);
    };

    const handleBuyoutCompleted = (data: {
      tileId: number;
      tileName: string;
      houses: number;
      buyerId: string;
      buyerUsername: string;
      sellerId: string;
      sellerUsername: string;
      finalPrice: number;
      buyerNewBalance: number;
      sellerNewBalance: number;
    }) => {
      setBuyoutOffer(null);
      setActiveNegotiation(null);
      setWaitingForAction(false);

      setPlayers((prev) =>
        prev.map((p) => {
          if (p.id === data.buyerId) {
            const existing = p.properties || [];
            const withoutTile = existing.filter(
              (pr: any) => pr.position !== data.tileId,
            );
            return {
              ...p,
              balance: data.buyerNewBalance,
              properties: [
                ...withoutTile,
                {
                  position: data.tileId,
                  ownerId: data.buyerId,
                  houses: data.houses ?? 0,
                  hotels: 0,
                  isMortgaged: false,
                  mortgagedAtRoll: null,
                },
              ],
            };
          }
          if (p.id === data.sellerId) {
            return {
              ...p,
              balance: data.sellerNewBalance,
              properties: (p.properties || []).filter(
                (pr: any) => pr.position !== data.tileId,
              ),
            };
          }
          return p;
        }),
      );

      if (data.buyerId === currentPlayerId) {
        setMyProperties((prev) => [
          ...prev.filter((pr) => pr.position !== data.tileId),
          {
            position: data.tileId,
            ownerId: data.buyerId,
            houses: data.houses ?? 0,
            hotels: 0,
            isMortgaged: false,
            mortgagedAtRoll: null,
          },
        ]);
      } else if (data.sellerId === currentPlayerId) {
        setMyProperties((prev) =>
          prev.filter((pr) => pr.position !== data.tileId),
        );
      }

      pushEventLog(
        `${data.buyerUsername} đã mua lại ${data.tileName} từ ${data.sellerUsername} với giá $${Number(data.finalPrice).toLocaleString()}!`,
        'success',
      );
    };

    const handleBuyoutCancelled = (data: {
      reason?: string;
      tileName?: string;
    }) => {
      setBuyoutOffer(null);
      setActiveNegotiation(null);
      setWaitingForAction(false);
      if (data?.reason === 'TIMEOUT') {
        pushEventLog(
          `Hết 20 giây phản hồi — thương lượng mua lại ${data.tileName || 'đất'} đã tự động hủy.`,
          'warning',
        );
      } else if (data?.reason === 'REJECTED') {
        pushEventLog(
          `Thương lượng mua lại ${data.tileName || 'đất'} đã bị từ chối.`,
          'info',
        );
      }
    };

    socketService.on('CHAT_MESSAGE', handleChatMessage);
    socketService.on('BUYOUT_OFFER_AVAILABLE', handleBuyoutOfferAvailable);
    socketService.on('BUYOUT_NEGOTIATION_UPDATED', handleBuyoutNegotiationUpdated);
    socketService.on('BUYOUT_COMPLETED', handleBuyoutCompleted);
    socketService.on('BUYOUT_CANCELLED', handleBuyoutCancelled);
    socketService.on('CHAT_TYPING', handleChatTyping);
    socketService.on('TALISMAN_PLACED', handleTalismanPlaced);
    socketService.on('TALISMAN_TRIGGERED', handleTalismanTriggered);
    socketService.on('ITEM_THROWN', handleItemThrown);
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
    socketService.on('PLAYER_READY_UPDATED', handlePlayerReadyUpdated);
    socketService.on('GAME_STARTED', handleGameStarted);
    socketService.on('PLAYER_CHARACTER_UPDATED', handlePlayerCharacterUpdated);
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
      socketService.off('CHAT_MESSAGE', handleChatMessage);
      socketService.off('BUYOUT_OFFER_AVAILABLE', handleBuyoutOfferAvailable);
      socketService.off('BUYOUT_NEGOTIATION_UPDATED', handleBuyoutNegotiationUpdated);
      socketService.off('BUYOUT_COMPLETED', handleBuyoutCompleted);
      socketService.off('BUYOUT_CANCELLED', handleBuyoutCancelled);
      socketService.off('CHAT_TYPING', handleChatTyping);
      socketService.off('TALISMAN_PLACED', handleTalismanPlaced);
      socketService.off('TALISMAN_TRIGGERED', handleTalismanTriggered);
      socketService.off('ITEM_THROWN', handleItemThrown);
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
      socketService.off('PLAYER_READY_UPDATED', handlePlayerReadyUpdated);
      socketService.off('GAME_STARTED', handleGameStarted);
      socketService.off('PLAYER_CHARACTER_UPDATED', handlePlayerCharacterUpdated);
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
  }, [currentTurnId, testSessionId, currentPlayerId, commitTurn, pushEventLog, logStorageKey, triggerLaughBanner, triggerTurnTransitionDelay]);

  // ─── Xử lý sau khi animation Phaser hoàn thành ────────────────────────────
  useEffect(() => {
    const onAnimationDone = (event: Event) => {
      const data = pendingMoveDataRef.current;
      if (!data) {
        setIsPawnAnimating(false);
        return;
      }
      const donePlayerId = (event as CustomEvent)?.detail?.playerId;
      if (donePlayerId && donePlayerId !== data.playerId) return;
      pendingMoveDataRef.current = null;
      setIsPawnAnimating(false);

      // Đảm bảo position luôn khớp newPosition
      setPlayers(prev => prev.map(p =>
        p.id === data.playerId ? { ...p, position: data.newPosition } : p
      ));

      // Phát nổ sáng + liveToast khi quân cờ đáp trúng ô đang có bùa đối thủ (ưu tiên payload chuẩn từ TALISMAN_TRIGGERED)
      if (!data.rolledDoubleToGetOutOfJail && typeof data.newPosition === 'number') {
        const now = Date.now();
        const queuedTrigger = pendingTalismanTriggerRef.current;
        pendingTalismanTriggerRef.current = null;

        let targetTile: number | null = null;
        let ownerNames: string[] = [];
        let victimName =
          playersRef.current.find((p) => p.id === data.playerId)?.user?.username ||
          'Ai đó';

        if (queuedTrigger && queuedTrigger.victimPlayerId === data.playerId) {
          targetTile = queuedTrigger.tilePosition;
          ownerNames = queuedTrigger.ownerUsernames;
          victimName = queuedTrigger.victimUsername || victimName;
        } else {
          const matchedStamps = activeTalismansRef.current.filter(
            (t) =>
              t.tilePosition === data.newPosition &&
              t.playerId !== data.playerId &&
              t.expiresAt > now,
          );
          if (matchedStamps.length > 0) {
            targetTile = data.newPosition;
            ownerNames = Array.from(new Set(matchedStamps.map((t) => t.username)));
          }
        }

        if (targetTile !== null && ownerNames.length > 0) {
          const moveKey = `${data.playerId}:${targetTile}:${data.rollCount ?? now}`;
          if (lastTriggeredMoveKeyRef.current !== moveKey) {
            lastTriggeredMoveKeyRef.current = moveKey;
            setTalismanBursts((prev) => ({
              ...prev,
              [targetTile]: (prev[targetTile] || 0) + 1,
            }));
            playTalismanTriggerSound();
            const toastId = `${now}-${Math.random()}`;
            setLiveToast({
              id: toastId,
              message: `Bùa của ${ownerNames.join(', ')} linh nghiệm lên ${victimName} rồi!`,
              type: 'warning',
            });
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
            toastTimerRef.current = setTimeout(() => {
              setLiveToast(null);
            }, 3200);
          }
        }
      }

      // Vừa đổ đôi thoát tù: giữ nguyên lượt tại ô 10 để người chơi lắc tiếp mới di chuyển
      if (data.rolledDoubleToGetOutOfJail) {
        setShowJailOptions(false);
        setWaitingForAction(false);
        setCurrentTurnId(data.playerId);
        return;
      }

      const isPropertyCell =
        data.landedCell &&
        ['PROPERTY', 'RAILROAD', 'UTILITY'].includes(data.landedCell.type);

      const isSpecialCell =
        data.landedCell &&
        ['CHANCE', 'COMMUNITY_CHEST', 'INCOME_TAX', 'LUXURY_TAX', 'GO_TO_JAIL'].includes(data.landedCell.type);

      if (isPropertyCell) {
        if (
          data.landedCell.type === 'UTILITY' &&
          data.needsUtilityRoll &&
          !data.propertyDetails?.isMortgaged
        ) {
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
          if (data.rentPaid > 0 && !data.propertyDetails?.isMortgaged) {
            const payerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
            setRentPaidThisTurn(data.rentPaid);
            pushEventLog(`${payerName} bị thu tô -$${data.rentPaid} tại ${data.landedCell.name}`, 'error', {
              skipToast: data.playerId === currentPlayerId,
            });
          } else {
            setRentPaidThisTurn(0);
          }
          setPendingNextTurnId(data.nextTurnId ?? null);
        }
      } else if (isSpecialCell) {
        if ((data.chanceCard || data.communityChestCard) && !data.isCardEffect) {
          const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
          const cardObj = data.chanceCard || data.communityChestCard;
          const cardLabel = data.chanceCard ? 'Cơ Hội' : 'Khí Vận';
          const cardDetail = cardObj?.text ? `: "${cardObj.text}"` : '!';
          pushEventLog(`${playerName} rút thẻ ${cardLabel}${cardDetail}`, 'info', {
            skipToast: data.playerId === currentPlayerId,
          });
          setActiveCard(data.chanceCard || data.communityChestCard);
          setWaitingForAction(true);
          setPendingNextTurnId(data.nextTurnId ?? null);
        } else if (data.landedCell.type === 'GO_TO_JAIL') {
          const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
          pushEventLog(`${playerName} vừa bị bắt vào tù!`, 'error');
          if (data.nextTurnId) {
            if (data.talismansCleared) {
        setActiveTalismans([]);
        setTalismanBursts({});
        setHasUsedTalismanThisTurn(false);
      }

      setCurrentTurnId(data.nextTurnId);
      setIsPawnAnimating(false);
            setWaitingForAction(false);
            if (data.playerId === currentPlayerId && data.nextTurnId !== currentPlayerId) {
              socketService.endTurn(testSessionId, data.nextTurnId);
            }
          }
        } else {
          if (data.landedCell.type === 'INCOME_TAX' || data.landedCell.type === 'LUXURY_TAX') {
            const playerName = playersRef.current.find(p => p.id === data.playerId)?.user?.username || 'Ai đó';
            const taxAmount = data.landedCell.price || 0;
            const taxTitle = data.landedCell.name || (data.landedCell.type === 'INCOME_TAX' ? 'Thuế Thu Nhập' : 'Thuế Xa Xỉ');
            pushEventLog(`${playerName} vừa bị nộp ${taxTitle} -$${taxAmount}!`, 'warning', {
              skipToast: data.playerId === currentPlayerId && !isSpectator,
            });
            if (data.playerId === currentPlayerId && !isSpectator) {
              setTaxPopup({
                title: taxTitle,
                amount: taxAmount,
                playerName,
                isMyTurn: true,
                nextTurnId: data.nextTurnId ?? null,
              });
              setWaitingForAction(true);
              setPendingNextTurnId(data.nextTurnId ?? null);
            }
            // Giữ nguyên lượt hiện tại trên mọi màn hình cho tới khi người nộp thuế bấm xác nhận (TURN_ENDED)
            return;
          }
          if (data.nextTurnId) {
            if (data.talismansCleared) {
        setActiveTalismans([]);
        setTalismanBursts({});
        setHasUsedTalismanThisTurn(false);
      }

      setCurrentTurnId(data.nextTurnId);
      setIsPawnAnimating(false);
            setWaitingForAction(false); // Quan trọng để mở khóa nút tung xúc xắc hoặc cho phép chuyển turn
            if (data.playerId === currentPlayerId && data.nextTurnId !== currentPlayerId) {
              socketService.endTurn(testSessionId, data.nextTurnId);
            }
          }
        }
      } else {
        if (data.nextTurnId) {
          if (data.talismansCleared) {
        setActiveTalismans([]);
        setTalismanBursts({});
        setHasUsedTalismanThisTurn(false);
      }

      setCurrentTurnId(data.nextTurnId);
      setIsPawnAnimating(false);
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
  }, [currentPlayerId, testSessionId, isSpectator, pushEventLog]);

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
    if (!currentTurnId || !currentLandedCell || isBuyingProperty) return;
    setIsBuyingProperty(true);
    socketService.buyProperty(
      testSessionId,
      currentTurnId,
      currentLandedCell.position,
      (ok, err, turnEnded) => {
        setIsBuyingProperty(false);
        if (ok) {
          if (turnEnded) {
            setCurrentLandedCell(null);
            setCurrentPropertyOwnerId(null);
            setCurrentPropertyDetails(null);
            setRentPaidThisTurn(0);
            setWaitingForAction(false);
            setPendingNextTurnId(null);
          } else {
            commitTurn();
          }
        } else if (err) {
          pushEventLog(err, 'error');
        }
      },
      pendingNextTurnId,
    );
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
    if (!currentTurnId || !currentLandedCell || isUpgradingProperty) return;
    setIsUpgradingProperty(true);
    socketService.upgradeProperty(
      testSessionId,
      currentTurnId,
      currentLandedCell.position,
      (ok, err, turnEnded) => {
        setIsUpgradingProperty(false);
        if (ok) {
          if (turnEnded) {
            setCurrentLandedCell(null);
            setCurrentPropertyOwnerId(null);
            setCurrentPropertyDetails(null);
            setRentPaidThisTurn(0);
            setWaitingForAction(false);
            setPendingNextTurnId(null);
          } else {
            commitTurn();
          }
        } else if (err) {
          pushEventLog(err, 'error');
        }
      },
      pendingNextTurnId,
    );
  };

  const handleSkipUpgrade = () => commitTurn();
  const handleAcknowledgeRent = () => {
    if (!currentTurnId || !currentLandedCell) return;
    // Đất đang thế chấp hoặc không phải nộp tô: không gọi PAY_RENT, đóng modal và chuyển lượt luôn
    if (currentPropertyDetails?.isMortgaged || rentPaidThisTurn <= 0) {
      commitTurn();
      return;
    }
    // Gọi PAY_RENT — server sẽ trừ tiền thực sự và broadcast RENT_PAID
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
  const activeRoomPlayers = players.filter((p) => p.role === 'PLAYER' && !p.isBankrupt);
  const readyPlayerCount = activeRoomPlayers.filter((p) => Boolean(p.isReady)).length;
  const isMyPlayerReady = Boolean(myPlayer?.isReady);
  const isWaitingToStart = gameStatus === 'WAITING';
  const canRoll =
    !isWaitingToStart &&
    isReady &&
    !isRolling &&
    !waitingForAction &&
    !isTurnTransitioning &&
    !!currentTurnId &&
    currentTurnId === currentPlayerId;

  const handleToggleReady = () => {
    if (isSpectator || !isWaitingToStart) return;
    void socketService.toggleReady(testSessionId, currentPlayerId).then((res) => {
      if (!res.ok && res.error) {
        pushEventLog(res.error, 'error');
      }
    });
  };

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

  useEffect(() => {
    const onSteppedOnGo = (event: Event) => {
      const pid = (event as CustomEvent)?.detail?.playerId;
      if (pid === currentPlayerId) {
        setGoFlushSignal((prev) => prev + 1);
      }
    };
    window.addEventListener('playerSteppedOnGo', onSteppedOnGo);
    return () => window.removeEventListener('playerSteppedOnGo', onSteppedOnGo);
  }, [currentPlayerId]);

  useEffect(() => {
    if (!inspectedCell && interactionMode === 'idle') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (interactionMode !== 'idle') {
          setInteractionMode('idle');
          return;
        }
        setInspectedCell(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [inspectedCell, interactionMode]);

  const isJailModalOpen =
    showJailOptions &&
    currentTurnId === currentPlayerId &&
    !isSpectator &&
    (currentTurnPlayer?.jailTurns ?? 0) > 0;

  const activeMinimizableModal: { key: string; label: string } | null = isAuctionModalOpen
    ? { key: `auction-${auctionData?.position ?? ''}`, label: 'Phiên đấu giá' }
    : activeCard
      ? {
          key: `card-${activeCard.type}-${activeCard.id ?? activeCard.text ?? ''}`,
          label: activeCard.type === 'CHANCE' ? 'Thẻ Cơ Hội' : 'Thẻ Khí Vận',
        }
      : utilityRollPending || utilityRollResult
        ? {
            key: `utility-${utilityRollPending?.position ?? utilityRollResult?.position ?? ''}`,
            label: 'Tiền Điện / Nước',
          }
        : taxPopup
          ? { key: `tax-${taxPopup.title}-${taxPopup.amount}`, label: taxPopup.title }
          : isJailModalOpen
            ? { key: `jail-${currentTurnId ?? ''}`, label: 'Đang ở tù' }
            : currentLandedCell
              ? {
                  key: `property-${currentLandedCell.position}-${currentPropertyOwnerId ?? 'sale'}`,
                  label: currentLandedCell.name || 'Chi tiết ô đất',
                }
              : null;

  const activeModalKey = activeMinimizableModal?.key ?? null;
  useEffect(() => {
    setIsModalMinimized(false);
  }, [activeModalKey]);

  const isMyActionTurn =
    !!currentTurnId && currentTurnId === currentPlayerId && !isSpectator;

  const hasMyActionModalOpen =
    isJailModalOpen ||
    !!taxPopup ||
    isAuctionModalOpen ||
    !!voteEndData?.isOpen ||
    isGameOver ||
    (isMyActionTurn &&
      (!!currentLandedCell ||
        !!activeCard ||
        !!utilityRollPending ||
        !!utilityRollResult));

  const isMyBlockingModalVisible = hasMyActionModalOpen && !isModalMinimized;

  useEffect(() => {
    if (isMyBlockingModalVisible && interactionMode !== 'idle') {
      setInteractionMode('idle');
    }
  }, [isMyBlockingModalVisible, interactionMode]);

  const myUsername = myPlayer?.user?.username || 'Người chơi';

  const handlePlaceTalismanOnTile = useCallback(
    async (tilePosition: number) => {
      if (isSpectator) return;
      setInteractionMode('idle');
      if (currentTurnId === currentPlayerId) {
        showInteractionFeedback('Chỉ được dán bùa trong lượt người chơi khác!');
        return;
      }
      if (hasUsedTalismanThisTurn) {
        showInteractionFeedback(
          'Bạn đã dán bùa ở lượt này rồi, sang người mới sẽ hồi lại!',
        );
        return;
      }
      const res = await socketService.placeTalisman(
        testSessionId,
        currentPlayerId,
        myUsername,
        tilePosition,
      );
      if (!res.ok) {
        showInteractionFeedback(res.error || 'Chưa thể dán bùa lúc này.');
      } else {
        setHasUsedTalismanThisTurn(true);
      }
    },
    [
      isSpectator,
      currentTurnId,
      currentPlayerId,
      hasUsedTalismanThisTurn,
      testSessionId,
      myUsername,
      showInteractionFeedback,
    ],
  );

  const handleThrowItemAtTarget = useCallback(
    async (targetPlayerId: string) => {
      if (
        isSpectator ||
        !targetPlayerId ||
        targetPlayerId === currentPlayerId
      ) {
        return;
      }
      const now = Date.now();
      if (throwCooldownUntilRef.current > now) {
        return;
      }
      const res = await socketService.throwItem(
        testSessionId,
        currentPlayerId,
        myUsername,
        targetPlayerId,
        selectedThrowItem,
      );
      if (!res.ok) {
        showInteractionFeedback(res.error || 'Chưa thể ném vật phẩm lúc này.');
      } else {
        const committedAt = Date.now();
        throwCooldownUntilRef.current = committedAt + 1000;
        setIsThrowCoolingDown(true);
        setThrowCooldownCycleKey((k) => k + 1);
        if (throwCooldownTimerRef.current) {
          clearTimeout(throwCooldownTimerRef.current);
        }
        throwCooldownTimerRef.current = setTimeout(() => {
          setIsThrowCoolingDown(false);
        }, 1000);
      }
    },
    [
      isSpectator,
      currentPlayerId,
      testSessionId,
      myUsername,
      selectedThrowItem,
      showInteractionFeedback,
    ],
  );

  const handleProjectileArrive = useCallback((flight: ProjectileFlight) => {
    setActiveProjectiles((prev) => prev.filter((f) => f.id !== flight.id));
    playItemImpactSound(flight.item);
    setPawnHits((prev) => ({
      ...prev,
      [flight.targetPlayerId]: {
        tick: (prev[flight.targetPlayerId]?.tick || 0) + 1,
        item: flight.item,
      },
    }));
    const impactEntry: ImpactVfx = {
      id: flight.id,
      targetPlayerId: flight.targetPlayerId,
      item: flight.item,
    };
    setActiveImpacts((prev) => [...prev.slice(-7), impactEntry]);

    const ttlMs = flight.item === 'tomato' ? 2550 : 1150;
    const cleanupTimer = setTimeout(() => {
      setActiveImpacts((prev) => prev.filter((imp) => imp.id !== flight.id));
    }, ttlMs);
    impactTimersRef.current.push(cleanupTimer);
  }, []);

  const hasBlockingModal = Boolean(
    isMyBlockingModalVisible || isRolling || isPawnAnimating || inspectedCell
  );

  const getCellOwnershipInfo = (position: number) => {
    for (const p of players) {
      const prop = (p.properties || []).find((pr: any) => pr.position === position);
      if (prop) {
        return { owner: p, property: prop };
      }
    }
    return { owner: null, property: null };
  };

  const getCurrentRentInfo = (cell: any, owner: any, property: any): { label: string; highlightRow?: number | string } => {
    if (!cell) return { label: '' };
    if (!['PROPERTY', 'RAILROAD', 'UTILITY'].includes(cell.type)) {
      if (cell.type === 'GO') return { label: 'Nhận +$200 khi đi qua' };
      if (cell.type === 'JAIL') return { label: 'Thăm Tù (An toàn)' };
      if (cell.type === 'FREE_PARKING') return { label: 'Đỗ Xe Miễn Phí' };
      if (cell.type === 'GO_TO_JAIL') return { label: 'Vào Tù ngay lập tức' };
      if (cell.type === 'INCOME_TAX' || cell.type === 'LUXURY_TAX') return { label: `Nộp thuế -$${cell.price || 0}` };
      if (cell.type === 'CHANCE') return { label: 'Rút thẻ Cơ Hội' };
      if (cell.type === 'COMMUNITY_CHEST') return { label: 'Rút thẻ Khí Vận' };
      return { label: '' };
    }
    if (!owner || !property) {
      return { label: `Giá mua: $${cell.price || 0}` };
    }
    if (property.isMortgaged) {
      return { label: '$0 (Đang thế chấp)' };
    }
    if (cell.type === 'PROPERTY') {
      if (property.hotels > 0) return { label: `Tiền tô: $${cell.rentHotel || 0} (Khách sạn)`, highlightRow: cell.rentHotel };
      if (property.houses === 4) return { label: `Tiền tô: $${cell.rent4Houses || 0} (4 nhà)`, highlightRow: cell.rent4Houses };
      if (property.houses === 3) return { label: `Tiền tô: $${cell.rent3Houses || 0} (3 nhà)`, highlightRow: cell.rent3Houses };
      if (property.houses === 2) return { label: `Tiền tô: $${cell.rent2Houses || 0} (2 nhà)`, highlightRow: cell.rent2Houses };
      if (property.houses === 1) return { label: `Tiền tô: $${cell.rent1House || 0} (1 nhà)`, highlightRow: cell.rent1House };
      const sameColorCells = boardData.filter((c) => c.type === 'PROPERTY' && c.color && c.color === cell.color);
      const ownerPositions = new Set((owner.properties || []).map((pr: any) => pr.position));
      const ownsFullSet = sameColorCells.length > 0 && sameColorCells.every((c) => ownerPositions.has(c.position));
      if (ownsFullSet) {
        const setRent = cell.rentWithColorSet || (cell.baseRent || 0) * 2;
        return { label: `Tiền tô: $${setRent} (Đủ bộ màu ×2)`, highlightRow: setRent };
      }
      return { label: `Tiền tô: $${cell.baseRent || 0}`, highlightRow: cell.baseRent };
    }
    if (cell.type === 'RAILROAD') {
      const rrCount = (owner.properties || []).filter((pr: any) => [5, 15, 25, 35].includes(pr.position)).length;
      const rrRent = [25, 50, 100, 200][Math.min(Math.max(rrCount - 1, 0), 3)];
      return { label: `Tiền tô: $${rrRent} (${rrCount} ga)`, highlightRow: rrRent };
    }
    const utilCount = (owner.properties || []).filter((pr: any) => [12, 28].includes(pr.position)).length;
    const mult = utilCount >= 2 ? 10 : 4;
    return { label: `Tiền tô: ${mult}× xúc xắc (${utilCount} công ty)`, highlightRow: mult };
  };

  // Tạm ẩn nút Công cụ test (Dev Tools); đổi thành true khi cần mở lại để kiểm thử
  const showDevToolsButton = false;

  const handleRequestVoteEndGame = () => {
    setIsCompactRoomMenuOpen(false);
    if (window.confirm('Bạn muốn đề xuất kết thúc game ngay bây giờ và tính bảng xếp hạng?')) {
      socketService.voteEndGame(testSessionId, currentPlayerId);
    }
  };

  const handleRequestLeaveRoom = () => {
    setIsCompactRoomMenuOpen(false);
    if (
      window.confirm(
        'Bạn có chắc chắn muốn rời phòng? Nếu ván đang diễn ra, bạn sẽ bị xử thua ngay lập tức!'
      )
    ) {
      localStorage.removeItem('monopoly_active_session');
      sessionStorage.removeItem('monopoly_session');
      broadcastTabEvent({ type: 'ROOM_LEFT', sessionId: testSessionId });
      socketService.leaveRoom(testSessionId, currentPlayerId, () => {
        window.location.href = '/lobby';
      });
    }
  };

  const renderAssetInventoryBody = (inDrawer = false) => {
    const filteredProperties = currentPlayerProperties.filter((prop: any) => {
      const cellDef = boardData.find((c) => c.position === prop.position);
      if (!cellDef) return false;
      if (assetFilterTab === 'property') return cellDef.type === 'PROPERTY';
      if (assetFilterTab === 'other') {
        return cellDef.type === 'RAILROAD' || cellDef.type === 'UTILITY';
      }
      if (assetFilterTab === 'mortgaged') return Boolean(prop.isMortgaged);
      return true;
    });

    const filterTabs: Array<{
      key: 'all' | 'property' | 'other' | 'mortgaged';
      label: string;
    }> = [
      { key: 'all', label: 'Tất cả' },
      { key: 'property', label: 'Đất' },
      { key: 'other', label: 'Khác' },
      { key: 'mortgaged', label: 'Thế chấp' },
    ];

    return (
      <>
        {currentPlayerProperties.length > 0 && (
          <div className="bg-[#f4f1ea] p-1 rounded-xl grid grid-cols-4 gap-1 mb-2.5 shrink-0 border border-[#e5dfd3]">
            {filterTabs.map((tab) => {
              const isActive = assetFilterTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setAssetFilterTab(tab.key)}
                  className={`py-1 px-1 rounded-lg text-[11px] font-display whitespace-nowrap transition-colors cursor-pointer text-center ${
                    isActive
                      ? 'bg-white text-slate-900 font-bold shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-500 font-semibold hover:text-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="overflow-y-auto flex-1 min-h-0 flex flex-col gap-2 p-0.5 pr-1.5 custom-scrollbar">
          {currentPlayerProperties.length === 0 ? (
            <div className="bg-inset-well border-dashed border-[#c7ba9e] text-slate-500 text-xs text-center py-5 italic rounded-xl font-medium">
              Chưa sở hữu tài sản nào
            </div>
          ) : filteredProperties.length === 0 ? (
            <div className="bg-inset-well text-slate-500 text-xs text-center py-5 rounded-xl font-medium">
              Chưa có tài sản nào ở mục này
            </div>
          ) : (
            filteredProperties.map((prop: any) => {
              const cellDef = boardData.find((c) => c.position === prop.position);
              if (!cellDef) return null;
              const isMortgaged = prop.isMortgaged;
              const hasHouses = prop.houses > 0 || prop.hotels > 0;
              const isRailroad = cellDef.type === 'RAILROAD';
              const isUtility = cellDef.type === 'UTILITY';
              const isWaterUtility =
                isUtility &&
                (cellDef.position === 28 ||
                  String(cellDef.name || '').toLowerCase().includes('nước'));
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
                  onMouseEnter={() => setHoveredAssetPos(prop.position)}
                  onMouseLeave={() =>
                    setHoveredAssetPos((prev) => (prev === prop.position ? null : prev))
                  }
                  onClick={() => {
                    setHoveredCell(null);
                    if (inDrawer) setIsAssetDrawerOpen(false);
                    setInspectedCell(cellDef);
                  }}
                  title="Nhấn để xem chi tiết ô đất"
                  className={`bg-inset-well hover:bg-[#ebe7dd] rounded-xl p-2.5 flex flex-col gap-2 cursor-pointer transition-colors ${
                    hoveredAssetPos === prop.position
                      ? '!border-amber-400 ring-1 ring-inset ring-amber-400'
                      : ''
                  } ${isMortgaged ? 'opacity-70' : ''}`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <div className="min-w-0">
                      <div className="text-slate-900 font-bold text-sm leading-tight truncate">
                        {cellDef.name}
                      </div>
                      <div className="text-slate-500 text-xs mt-1 font-medium flex items-center gap-1">
                        {isMortgaged ? (
                          <>
                            <Lock className="w-3.5 h-3.5 text-red-500 shrink-0" />
                            <span>
                              {remainingCooldownRolls > 0
                                ? `Đang thế chấp · chờ ${remainingCooldownRolls} lần đổ`
                                : 'Đang thế chấp'}
                            </span>
                          </>
                        ) : isRailroad ? (
                          <>
                            <TrainFront className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>Bến xe</span>
                          </>
                        ) : isUtility ? (
                          <>
                            {isWaterUtility ? (
                              <Droplets className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            ) : (
                              <Zap className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                            <span>Tiện ích</span>
                          </>
                        ) : hasHouses ? (
                          <>
                            <Home className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            <span>{prop.houses} Nhà,</span>
                            <Building2 className="w-3.5 h-3.5 text-amber-700 shrink-0 ml-0.5" />
                            <span>{prop.hotels} KS</span>
                          </>
                        ) : (
                          <>
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>Chưa xây nhà</span>
                          </>
                        )}
                      </div>
                    </div>
                    {isMortgaged ? (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          socketService.unmortgageProperty(testSessionId, currentPlayerId, prop.position);
                        }}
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
                        onClick={(e) => {
                          e.stopPropagation();
                          if (
                            hasHouses &&
                            !window.confirm(
                              `${cellDef.name} đang có nhà/khách sạn. Thế chấp sẽ dỡ bỏ toàn bộ nhà/khách sạn trên ô này. Bạn có chắc chắn muốn thế chấp?`
                            )
                          ) {
                            return;
                          }
                          socketService.mortgageProperty(testSessionId, currentPlayerId, prop.position);
                        }}
                        disabled={!isMyTurn}
                        className="btn-3d-base btn-3d-ruby text-[11px] py-1.5 px-2.5 shrink-0"
                        title={
                          hasHouses
                            ? 'Thế chấp nhận nửa giá (dỡ toàn bộ nhà/khách sạn)'
                            : 'Thế chấp nhận nửa giá'
                        }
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
      </>
    );
  };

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
        gameStatus={gameStatus}
        layoutMode={
          isMobilePortrait
            ? 'strip'
            : isMobileLandscape
              ? 'compact'
              : isTablet
                ? 'tablet'
                : 'desktop'
        }
        canChangeCharacter={
          !isSpectator &&
          (isWaitingToStart || players.every((p) => (p.rollCount ?? 0) === 0))
        }
        onChangeCharacter={(nextType) => {
          setPlayers((prev) =>
            prev.map((p) =>
              p.id === currentPlayerId
                ? { ...p, characterType: nextType }
                : p,
            ),
          );
          try {
            localStorage.setItem('monopoly_character_type', nextType);
          } catch {
            // ignore
          }
          void socketService
            .updateCharacter(testSessionId, currentPlayerId, nextType)
            .then((res) => {
              if (!res.ok && res.error) {
                pushEventLog(res.error, 'warning');
              }
            });
        }}
      />

      {/* 3D Diorama Orbit Scene (hỗ trợ chuột + cảm ứng 1 ngón xoay + 2 ngón pinch-to-zoom) */}
      <div
        ref={sceneRef}
        className="diorama-perspective-scene z-10 cursor-grab active:cursor-grabbing touch-none"
        onPointerDown={handleBoardPointerDown}
        onPointerMove={handleBoardPointerMove}
        onPointerUp={handleBoardPointerUp}
        onPointerCancel={handleBoardPointerUp}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') handleBoardPointerUp(e);
        }}
        onDoubleClick={() => setZoomLevel(1)}
      >
        {/* 3D Floating Island Block Container */}
        <div
          className="diorama-island-block"
          style={{
            transform: `translateY(${
              isMobileLandscape
                ? rotX > 10
                  ? -12
                  : -4
                : rotX > 10
                  ? -24
                  : -10
            }px) scale(${boardScale * zoomLevel}) rotateX(${rotX}deg) rotateZ(${rotZ}deg)`,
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
            highlightedPosition={hoveredAssetPos}
            speechBubbles={speechBubbles}
            talismans={activeTalismans}
            talismanBursts={talismanBursts}
            projectiles={activeProjectiles}
            impacts={activeImpacts}
            pawnHits={pawnHits}
            isSelectingTalismanTile={interactionMode === 'talisman'}
            isSelectingThrowTarget={interactionMode === 'throw'}
            currentPlayerId={currentPlayerId}
            onPawnTargetClick={(targetId) => {
              void handleThrowItemAtTarget(targetId);
            }}
            onProjectileArrive={handleProjectileArrive}
            onCellHover={(pos, x, y) => {
              if (pos === null || isDraggingBoard || isMyBlockingModalVisible) {
                setHoveredCell(null);
              } else {
                setHoveredCell({ position: pos, x, y });
              }
            }}
            onCellClick={(pos) => {
              if (isMyBlockingModalVisible) return;
              if (interactionMode === 'talisman') {
                setHoveredCell(null);
                void handlePlaceTalismanOnTile(pos);
                return;
              }
              const cell = boardData.find((c) => c.position === pos);
              if (cell) {
                setHoveredCell(null);
                setInspectedCell(cell);
              }
            }}
          />

          {/* Hai điểm neo vô hình khớp vị trí chồng thẻ Khí Vận & Cơ Hội trên bàn 3D */}
          <div className="pointer-events-none absolute top-[16px] left-[16px] w-[800px] h-[800px] [transform-style:preserve-3d] [transform:translateZ(1px)]">
            <div
              ref={chestDeckRef}
              style={{
                position: 'absolute',
                left: '215px',
                top: '225px',
                width: '132px',
                height: '80px',
                transform: 'translate(-50%, -50%) rotateZ(-45deg)',
              }}
            />
            <div
              ref={chanceDeckRef}
              style={{
                position: 'absolute',
                left: '585px',
                top: '575px',
                width: '132px',
                height: '80px',
                transform: 'translate(-50%, -50%) rotateZ(-45deg)',
              }}
            />
          </div>
        </div>
      </div>

      {/* Floating 3D Orbit & Zoom Control Bar */}
      {isCompactHud ? (
        <div
          className="absolute left-1/2 -translate-x-1/2 z-40 bg-panel-tactile px-2 py-1 rounded-xl flex items-center gap-1"
          style={{
            bottom: isMobilePortrait
              ? 'calc(max(8px, var(--safe-bottom)) + 98px)'
              : 'max(8px, var(--safe-bottom))',
          }}
        >
          <button
            type="button"
            onClick={() => setRotZ((prev) => prev - 90)}
            className="btn-3d-base btn-3d-slate p-1.5 text-xs rounded-lg flex items-center justify-center"
            title="Xoay trái 90°"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-700" />
          </button>
          <button
            type="button"
            onClick={() => setRotZ((prev) => prev + 90)}
            className="btn-3d-base btn-3d-slate p-1.5 text-xs rounded-lg flex items-center justify-center"
            title="Xoay phải 90°"
          >
            <RotateCw className="w-3.5 h-3.5 text-slate-700" />
          </button>
          <button
            type="button"
            onClick={cycleCameraPreset}
            className="btn-3d-base btn-3d-emerald px-2 py-1 text-[10px] rounded-lg flex items-center gap-1"
            title="Đổi góc nhìn (3D / Isometric / Top-Down)"
          >
            <Compass className="w-3 h-3" />
            <span>{currentCameraPresetLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => setZoomLevel(1)}
            className="px-1.5 py-0.5 rounded-lg text-[10px] font-display font-black text-slate-800 hover:bg-[#f3ede0] transition-colors min-w-[38px] text-center cursor-pointer"
            title="Nhấn để đặt lại 100% (dùng 2 ngón chụm/tách để zoom)"
          >
            {Math.round(zoomLevel * 100)}%
          </button>
        </div>
      ) : (
        <div
          className={`absolute ${
            isTablet ? 'bottom-3 px-2.5 py-1.5 gap-1.5' : 'bottom-5 px-3.5 py-2 gap-2'
          } left-1/2 -translate-x-1/2 z-40 bg-panel-tactile rounded-2xl flex items-center`}
        >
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

          {/* Phóng to / Thu nhỏ đồng bộ với con lăn chuột & cảm ứng 2 ngón */}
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
            className={`btn-3d-base ${isTablet ? 'px-2.5' : 'px-3'} py-1.5 text-[11px] flex items-center gap-1.5 ${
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
            className={`btn-3d-base ${isTablet ? 'px-2.5' : 'px-3'} py-1.5 text-[11px] flex items-center gap-1.5 ${
              rotX === 50 && rotZ === -35 ? 'btn-3d-emerald' : 'btn-3d-slate'
            }`}
          >
            <Compass className="w-3.5 h-3.5" /> {isTablet ? 'ISO' : 'ISOMETRIC'}
          </button>

          <button
            onClick={() => {
              setRotX(0);
              setRotZ(0);
            }}
            className={`btn-3d-base ${isTablet ? 'px-2.5' : 'px-3'} py-1.5 text-[11px] flex items-center gap-1.5 ${
              rotX === 0 && rotZ === 0 ? 'btn-3d-emerald' : 'btn-3d-slate'
            }`}
          >
            <Eye className="w-3.5 h-3.5" /> {isTablet ? 'TOP' : 'TOP-DOWN'}
          </button>
        </div>
      )}

      {/* ── Compact Mobile HUD (Phone nằm ngang & Phone dọc dự phòng) vs Desktop/Tablet Column ── */}
      {isCompactHud ? (
        <>
          {/* 1. Cụm nút tiện ích góc trên phải: Tài sản (ngăn kéo) + Hướng dẫn + Cài đặt + Menu phòng */}
          <div
            className="absolute z-[138] flex items-center gap-1 pointer-events-auto"
            style={{
              top: 'max(8px, var(--safe-top))',
              right: 'max(8px, var(--safe-right))',
            }}
          >
            {!isSpectator && (
              <button
                type="button"
                onClick={() => {
                  setIsCompactRoomMenuOpen(false);
                  setIsAssetDrawerOpen((prev) => !prev);
                }}
                aria-label="Mở danh sách tài sản"
                title="Tài sản của bạn"
                className={`bg-panel-tactile h-8 px-2 rounded-xl flex items-center gap-1 text-[11px] font-display font-bold cursor-pointer transition-colors ${
                  isAssetDrawerOpen
                    ? '!bg-emerald-50 !border-emerald-500 text-emerald-900'
                    : 'text-slate-800 hover:bg-[#f3ede0]'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span className="bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none">
                  {currentPlayerProperties.length}
                </span>
              </button>
            )}

            <TutorToggleButton
              compact
              isOpen={isTutorialOpen}
              onToggle={() => {
                setIsSettingsOpen(false);
                setIsCompactRoomMenuOpen(false);
                toggleTutorial();
              }}
            />

            <button
              type="button"
              onClick={() => {
                closeTutorial();
                setIsCompactRoomMenuOpen(false);
                setIsSettingsOpen(true);
              }}
              aria-label="Cài đặt"
              title="Cài đặt âm thanh"
              className="bg-panel-tactile w-8 h-8 rounded-xl flex items-center justify-center text-slate-800 hover:bg-[#f3ede0] transition-colors cursor-pointer shrink-0"
            >
              <Settings className="w-4 h-4" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setIsCompactRoomMenuOpen((prev) => !prev)}
                aria-label="Tùy chọn phòng"
                title="Nghỉ game / Rời phòng"
                className={`bg-panel-tactile w-8 h-8 rounded-xl flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  isCompactRoomMenuOpen
                    ? '!bg-amber-100 !border-amber-400 text-amber-950'
                    : 'text-slate-800 hover:bg-[#f3ede0]'
                }`}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {isCompactRoomMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsCompactRoomMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute top-9 right-0 z-50 w-40 bg-modal-tactile rounded-xl p-1.5 flex flex-col gap-1.5 shadow-xl">
                    {!isSpectator && (
                      <button
                        type="button"
                        onClick={handleRequestVoteEndGame}
                        className="btn-3d-base btn-3d-gold py-2 px-2.5 text-xs flex items-center justify-start gap-1.5 w-full"
                      >
                        <Flag className="w-3.5 h-3.5 text-amber-950 shrink-0" />
                        <span>Nghỉ Game</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleRequestLeaveRoom}
                      className="btn-3d-base btn-3d-slate py-2 px-2.5 text-xs flex items-center justify-start gap-1.5 w-full"
                    >
                      <LogOut className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                      <span>Rời Phòng</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* 2. Ngăn kéo Tài sản trượt từ mép phải khi bấm nút Tài sản */}
          {!isSpectator && isAssetDrawerOpen && (
            <>
              <div
                className="fixed inset-0 bg-slate-950/30 z-[146]"
                onClick={() => setIsAssetDrawerOpen(false)}
                aria-hidden="true"
              />
              <div
                className="fixed z-[147] bg-panel-tactile rounded-2xl p-3 flex flex-col shadow-2xl animate-toast-pop"
                style={{
                  top: 'max(8px, var(--safe-top))',
                  right: 'max(8px, var(--safe-right))',
                  bottom: 'max(8px, var(--safe-bottom))',
                  width: 'min(304px, calc(100vw - 20px))',
                }}
              >
                <div className="flex items-center justify-between gap-2 border-b border-[#e8e3d9] pb-2 mb-2 shrink-0">
                  <span className="font-display font-bold text-sm text-slate-900 flex items-center gap-1.5">
                    <Briefcase className="w-4 h-4 text-emerald-700" />
                    <span>TÀI SẢN CỦA BẠN</span>
                    <span className="bg-emerald-100 text-emerald-800 font-display text-xs px-2 py-0.5 rounded-full font-bold">
                      {currentPlayerProperties.length}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsAssetDrawerOpen(false)}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-600 hover:bg-[#efe7d6] hover:text-slate-900 cursor-pointer"
                    title="Đóng danh sách tài sản"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {renderAssetInventoryBody(true)}
              </div>
            </>
          )}

          {/* 3. Cụm thao tác cốt lõi góc dưới phải: Dán bùa/Ném đồ + Số dư + Lắc xúc xắc */}
          <div
            className="absolute z-[135] w-[176px] flex flex-col gap-1.5 pointer-events-auto"
            style={{
              bottom: 'max(8px, var(--safe-bottom))',
              right: 'max(8px, var(--safe-right))',
            }}
          >
            {!isSpectator && !isMyBlockingModalVisible && !isGameOver && (
              <SocialInteractionBar
                compact
                mode={interactionMode}
                selectedItem={selectedThrowItem}
                players={players}
                currentPlayerId={currentPlayerId}
                isMyTurn={currentTurnId === currentPlayerId}
                hasUsedTalismanThisTurn={hasUsedTalismanThisTurn}
                isThrowCoolingDown={isThrowCoolingDown}
                throwCooldownCycleKey={throwCooldownCycleKey}
                feedbackMsg={interactionFeedback}
                onToggleMode={(nextMode) => setInteractionMode(nextMode)}
                onSelectItem={(item) => setSelectedThrowItem(item)}
                onThrowAtTarget={(targetId) => {
                  void handleThrowItemAtTarget(targetId);
                }}
              />
            )}

            <div className="bg-panel-tactile rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-1.5 text-slate-900">
              <div className="min-w-0">
                <div
                  className={`font-bold text-[9px] uppercase tracking-wider truncate leading-tight ${
                    isWaitingToStart
                      ? 'text-amber-700'
                      : currentTurnId === currentPlayerId
                        ? 'text-emerald-700'
                        : 'text-slate-500'
                  }`}
                >
                  {isWaitingToStart
                    ? `Sẵn sàng: ${readyPlayerCount}/${activeRoomPlayers.length}`
                    : currentTurnName
                      ? currentTurnId === currentPlayerId
                        ? 'Lượt bạn'
                        : currentTurnName
                      : 'Đang chờ'}
                </div>
                {isWaitingToStart && activeRoomPlayers.length < 2 && (
                  <div className="text-slate-500 text-[9px] font-bold leading-tight truncate">
                    Cần ≥ 2 người
                  </div>
                )}
                {!isWaitingToStart && waitingForAction && (
                  <div className="text-amber-700 text-[9px] font-bold uppercase leading-tight flex items-center gap-0.5">
                    <Clock className="w-2.5 h-2.5 shrink-0" /> Chờ xử lý
                  </div>
                )}
              </div>

              <div className="text-right shrink-0">
                <AnimatedBalance
                  balance={myBalance}
                  ready={!!myPlayer}
                  paused={hasBlockingModal}
                  flushGainSignal={goFlushSignal}
                />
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
                className="btn-3d-base btn-3d-ruby w-full py-2 text-xs animate-pulse flex items-center justify-center gap-1.5 rounded-xl"
              >
                <Flame className="w-4 h-4 text-white" /> PHÁ SẢN
              </button>
            )}

            {isCurrentTurnOffline && (
              <div className="bg-panel-active rounded-xl p-2 flex flex-col gap-1">
                <div className="text-[10px] font-extrabold text-amber-900 flex items-center justify-between gap-1">
                  <span className="truncate">{currentTurnName || 'Đối thủ'} OFF</span>
                  <span className="text-[10px] font-black text-amber-700 shrink-0">
                    {offlineSkipRemainingSec > 0 ? `${offlineSkipRemainingSec}s` : 'Sẵn sàng'}
                  </span>
                </div>
                <button
                  onClick={() => socketService.skipOfflineTurn(testSessionId, currentPlayerId)}
                  disabled={offlineSkipRemainingSec > 0}
                  className="btn-3d-base btn-3d-gold w-full py-1.5 text-[10px] rounded-lg"
                >
                  {offlineSkipRemainingSec > 0
                    ? `BỎ QUA SAU ${offlineSkipRemainingSec}S`
                    : 'BỎ QUA LƯỢT OFF'}
                </button>
              </div>
            )}

            {isWaitingToStart && !isSpectator ? (
              <button
                type="button"
                onClick={handleToggleReady}
                className={`btn-3d-base w-full py-2.5 px-2 text-xs tracking-wide flex items-center justify-center gap-1.5 rounded-xl ${
                  isMyPlayerReady ? 'btn-3d-gold' : 'btn-3d-emerald'
                }`}
              >
                <Check className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {isMyPlayerReady ? 'HỦY SẴN SÀNG' : 'SẴN SÀNG'}
                </span>
              </button>
            ) : isModalMinimized && activeMinimizableModal ? (
              <button
                type="button"
                onClick={() => setIsModalMinimized(false)}
                className="btn-3d-base btn-3d-gold w-full py-2.5 px-2.5 text-xs tracking-wide flex items-center justify-center gap-1.5 rounded-xl"
              >
                <Maximize2 className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  MỞ LẠI: {activeMinimizableModal.label.toUpperCase()}
                </span>
              </button>
            ) : !isSpectator ? (
              <button
                onClick={handleRollDice}
                disabled={!canRoll || (currentTurnId === currentPlayerId && myBalance < 0)}
                className={`btn-3d-base w-full py-2.5 px-2 text-xs tracking-wide flex items-center justify-center gap-1.5 rounded-xl ${
                  !canRoll || (currentTurnId === currentPlayerId && myBalance < 0)
                    ? 'btn-3d-disabled'
                    : 'btn-3d-emerald'
                }`}
              >
                {currentTurnId !== currentPlayerId ? (
                  <>
                    <Clock className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      ĐỢI {currentTurnName ? currentTurnName.toUpperCase() : 'LƯỢT'}...
                    </span>
                  </>
                ) : isTurnTransitioning ? (
                  <>
                    <Clock className="w-4 h-4 shrink-0" /> CHUYỂN LƯỢT...
                  </>
                ) : isRolling ? (
                  <>
                    <Dices className="w-4 h-4 text-white animate-spin shrink-0" /> ĐANG LẮC...
                  </>
                ) : waitingForAction ? (
                  <>
                    <Clock className="w-4 h-4 shrink-0" /> CHỜ QUYẾT ĐỊNH
                  </>
                ) : myBalance < 0 ? (
                  <>
                    <AlertTriangle className="w-4 h-4 shrink-0" /> TRẢ NỢ / PHÁ SẢN
                  </>
                ) : (
                  <>
                    <Dices className="w-4 h-4 text-white shrink-0" /> LẮC XÚC XẮC
                  </>
                )}
              </button>
            ) : null}
          </div>
        </>
      ) : (
        <div
          className={`absolute ${
            isTablet
              ? vpWidth >= vpHeight
                ? 'top-3 right-3 bottom-3 w-64 gap-2'
                : 'top-3 right-3 bottom-3 w-60 gap-2'
              : 'top-5 right-6 bottom-5 w-80 gap-3'
          } z-[135] flex flex-col pointer-events-none`}
        >
          {/* 1. Thanh hành động phòng + Nút Hướng dẫn + Nút Cài đặt + Menu Dev Tools thu gọn */}
          <div className="flex items-center justify-end gap-1.5 pointer-events-auto relative shrink-0 flex-wrap">
            {showDevToolsButton && (
              <button
                onClick={() => setShowDevTools((prev) => !prev)}
                className={`btn-3d-base p-2 text-xs rounded-2xl ${
                  showDevTools ? 'btn-3d-gold' : 'btn-3d-slate'
                }`}
                title="Công cụ test (Dev Tools)"
              >
                <Wrench className="w-4 h-4" />
              </button>
            )}

            <TutorToggleButton
              size="hud"
              compact={isTablet}
              isOpen={isTutorialOpen}
              onToggle={() => {
                setIsSettingsOpen(false);
                toggleTutorial();
              }}
            />

            <button
              type="button"
              onClick={() => {
                closeTutorial();
                setIsSettingsOpen(true);
              }}
              aria-label="Cài đặt"
              title="Cài đặt âm thanh"
              className="bg-panel-tactile w-9 h-9 rounded-2xl flex items-center justify-center text-slate-800 hover:bg-[#f3ede0] transition-colors cursor-pointer shrink-0"
            >
              <Settings className="w-4 h-4" />
            </button>

            {!isSpectator && (
              <button
                onClick={handleRequestVoteEndGame}
                className={`btn-3d-base btn-3d-gold py-2 ${
                  isTablet ? 'px-2.5 text-[11px]' : 'px-3 text-xs'
                } flex items-center gap-1.5`}
              >
                <Flag className="w-3.5 h-3.5 text-white" /> Nghỉ Game
              </button>
            )}

            <button
              onClick={handleRequestLeaveRoom}
              className={`btn-3d-base btn-3d-slate py-2 ${
                isTablet ? 'px-2.5 text-[11px]' : 'px-3 text-xs'
              } flex items-center gap-1.5`}
            >
              <LogOut className="w-3.5 h-3.5 text-slate-700" /> Rời Phòng
            </button>

            {/* Popover Dev Tools thả xuống gọn gàng */}
            {showDevToolsButton && showDevTools && (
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
              className={`bg-panel-tactile rounded-2xl ${
                isTablet ? 'p-3' : 'p-4'
              } flex flex-col pointer-events-auto transition-all ${
                isInventoryOpen && currentPlayerProperties.length > 0
                  ? isTablet
                    ? 'max-h-[38vh] min-h-0'
                    : 'max-h-[48vh] min-h-0'
                  : 'shrink-0'
              }`}
            >
              <button
                onClick={() => setIsInventoryOpen((prev) => !prev)}
                className={`w-full text-slate-900 font-display font-bold ${
                  isTablet ? 'text-sm' : 'text-base'
                } flex justify-between items-center tracking-wide cursor-pointer ${
                  isInventoryOpen ? 'border-b border-[#e8e3d9] pb-2.5 mb-2.5' : ''
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Briefcase className="w-4 h-4 text-emerald-700" /> TÀI SẢN CỦA BẠN
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="bg-emerald-100 text-emerald-800 font-display text-xs px-2.5 py-0.5 rounded-full font-bold">
                    {currentPlayerProperties.length}
                  </span>
                  {isInventoryOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500" />
                  )}
                </span>
              </button>

              {isInventoryOpen && renderAssetInventoryBody(false)}
            </div>
          )}

          {/* Đẩy cụm hành động xuống đáy cột */}
          <div className="flex-1" />

          {/* 3. Khối trạng thái lượt + Số dư của bạn + Nút Lắc Xúc Xắc */}
          <div className="flex flex-col gap-2.5 pointer-events-auto shrink-0">
            {/* Menu tương tác xã hội (Dán bùa & Ném đồ) ngay phía trên panel Số dư — không bị tắt khi đối thủ mở popup */}
            {!isSpectator && !isMyBlockingModalVisible && !isGameOver && (
              <SocialInteractionBar
                mode={interactionMode}
                selectedItem={selectedThrowItem}
                players={players}
                currentPlayerId={currentPlayerId}
                isMyTurn={currentTurnId === currentPlayerId}
                hasUsedTalismanThisTurn={hasUsedTalismanThisTurn}
                isThrowCoolingDown={isThrowCoolingDown}
                throwCooldownCycleKey={throwCooldownCycleKey}
                feedbackMsg={interactionFeedback}
                onToggleMode={(nextMode) => setInteractionMode(nextMode)}
                onSelectItem={(item) => setSelectedThrowItem(item)}
                onThrowAtTarget={(targetId) => {
                  void handleThrowItemAtTarget(targetId);
                }}
              />
            )}
            <div
              className={`bg-panel-tactile rounded-2xl ${
                isTablet ? 'px-3 py-2.5' : 'px-4 py-3.5'
              } flex items-center justify-between text-slate-900`}
            >
              <div className="min-w-0">
                <div
                  className={`font-bold text-[11px] uppercase tracking-wider truncate ${
                    isWaitingToStart
                      ? 'text-amber-700'
                      : currentTurnId === currentPlayerId
                        ? 'text-emerald-700'
                        : 'text-slate-500'
                  }`}
                >
                  {isWaitingToStart
                    ? `Sẵn sàng: ${readyPlayerCount}/${activeRoomPlayers.length}`
                    : currentTurnName
                      ? currentTurnId === currentPlayerId
                        ? 'Lượt của bạn'
                        : `Lượt: ${currentTurnName}`
                      : 'Đang chờ...'}
                </div>
                {isWaitingToStart && activeRoomPlayers.length < 2 && (
                  <div className="text-slate-500 text-[10px] font-bold mt-1">
                    Cần tối thiểu 2 người chơi
                  </div>
                )}
                {!isWaitingToStart && waitingForAction && (
                  <div className="text-amber-700 text-[11px] font-bold mt-1 uppercase tracking-wider flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Chờ hành động
                  </div>
                )}
              </div>

              <div className="text-right shrink-0 pl-2">
                <div className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400">
                  Số dư
                </div>
                <AnimatedBalance
                  balance={myBalance}
                  ready={!!myPlayer}
                  paused={hasBlockingModal}
                  flushGainSignal={goFlushSignal}
                />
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
                className={`btn-3d-base btn-3d-ruby w-full ${
                  isTablet ? 'py-3 text-sm' : 'py-3.5 text-base'
                } animate-pulse flex items-center justify-center gap-2`}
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

            {isWaitingToStart && !isSpectator ? (
              <button
                type="button"
                onClick={handleToggleReady}
                className={`btn-3d-base w-full ${
                  isTablet ? 'py-3 text-base' : 'py-4 text-lg'
                } tracking-wider flex items-center justify-center gap-2 ${
                  isMyPlayerReady ? 'btn-3d-gold' : 'btn-3d-emerald'
                }`}
              >
                <Check className="w-5 h-5 shrink-0" />
                <span>{isMyPlayerReady ? 'HỦY SẴN SÀNG' : 'SẴN SÀNG'}</span>
              </button>
            ) : isModalMinimized && activeMinimizableModal ? (
              <button
                type="button"
                onClick={() => setIsModalMinimized(false)}
                className={`btn-3d-base btn-3d-gold w-full ${
                  isTablet ? 'py-3 px-3 text-xs' : 'py-4 px-4 text-sm'
                } tracking-wider flex items-center justify-center gap-2`}
              >
                <Maximize2 className="w-5 h-5 shrink-0" />
                <span className="truncate">
                  MỞ LẠI: {activeMinimizableModal.label.toUpperCase()}
                </span>
              </button>
            ) : !isSpectator ? (
              <button
                onClick={handleRollDice}
                disabled={!canRoll || (currentTurnId === currentPlayerId && myBalance < 0)}
                className={`btn-3d-base w-full ${
                  isTablet ? 'py-3 text-base' : 'py-4 text-lg'
                } tracking-wider flex items-center justify-center gap-2 ${
                  !canRoll || (currentTurnId === currentPlayerId && myBalance < 0)
                    ? 'btn-3d-disabled'
                    : 'btn-3d-emerald'
                }`}
              >
                {currentTurnId !== currentPlayerId ? (
                  <>
                    <Clock className="w-5 h-5" /> ĐỢI {currentTurnName ? currentTurnName.toUpperCase() : 'ĐỐI THỦ'}...
                  </>
                ) : isTurnTransitioning ? (
                  <>
                    <Clock className="w-5 h-5" /> ĐANG CHUYỂN LƯỢT...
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
            ) : null}
          </div>
        </div>
      )}

      {/* ── Utility Roll Modal (Tiền Điện / Nước) ───────────────────────────── */}
      {(() => {
        const utilityPos = utilityRollPending?.position ?? utilityRollResult?.position ?? null;
        const resolvedOwner =
          players.find((p) => p.id === (utilityRollResult?.ownerId ?? currentPropertyOwnerId)) ||
          (utilityPos !== null
            ? players.find((p) =>
                (p.properties || []).some((prop: any) => prop.position === utilityPos),
              )
            : null);
        const utilityOwnerName =
          utilityRollResult?.ownerName || resolvedOwner?.user?.username || null;
        const utilityCellName =
          utilityRollResult?.cellName ||
          (utilityPos !== null
            ? boardData.find((c) => c.position === utilityPos)?.name || null
            : null);

        return (
          <UtilityRollModal
            pending={utilityRollPending}
            result={utilityRollResult}
            isMyTurn={isMyActionTurn}
            currentTurnName={currentTurnName}
            ownerName={utilityOwnerName}
            cellName={utilityCellName}
            isOwnerMe={Boolean(resolvedOwner?.id && resolvedOwner.id === currentPlayerId)}
            hidden={isModalMinimized}
            nonBlocking={!isMyActionTurn}
            onMinimize={() => setIsModalMinimized(true)}
            onRoll={handleRollUtility}
            onComplete={() => {
              setUtilityRollResult(null);
              commitTurn();
            }}
          />
        );
      })()}

      {/* ── Card Modal (3D Curved Flight & Flip + Perspective-aware Meme) ──── */}
      {activeCard && (() => {
        const cardType = activeCard.type === 'CHANCE' ? 'CHANCE' : 'COMMUNITY_CHEST';
        const cardKey = `${cardType}-${activeCard.id ?? activeCard.text ?? activeCard.description}`;

        const reaction = resolveCardReaction({
          card: activeCard,
          drawerId: currentTurnId,
          viewerId: currentPlayerId,
          isViewerSpectator: isSpectator,
          players,
          boardData,
        });

        const badgeClassMap = {
          emerald: 'bg-emerald-100 border-emerald-700 text-emerald-900',
          ruby: 'bg-red-100 border-red-700 text-red-800',
          gold: 'bg-amber-100 border-amber-700 text-amber-950',
          slate: 'bg-[#f3ede0] border-slate-700 text-slate-800',
        };

        const buttonToneClass =
          reaction.badgeTone === 'ruby'
            ? 'btn-3d-ruby'
            : reaction.badgeTone === 'gold'
              ? 'btn-3d-gold'
              : reaction.badgeTone === 'slate'
                ? 'btn-3d-slate'
                : 'btn-3d-emerald';

        const showMemeImg = Boolean(reaction.imageSrc) && failedCardImgSrc !== reaction.imageSrc;

        return (
          <FlyingCardModal
            key={cardKey}
            cardType={cardType}
            originRef={cardType === 'CHANCE' ? chanceDeckRef : chestDeckRef}
            hidden={isModalMinimized}
            nonBlocking={!isMyActionTurn}
          >
            <div className="bg-modal-tactile rounded-2xl w-full max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden text-center relative">
              <div
                className={`px-4 sm:px-5 ${
                  isShortScreen ? 'pt-3 pb-2' : 'pt-5 pb-3'
                } border-b border-[#e8e3d9] flex items-center justify-between gap-2 shrink-0`}
              >
                <div
                  className={`font-display font-bold text-lg flex items-center gap-2 ${
                    cardType === 'CHANCE' ? 'text-amber-700' : 'text-sky-700'
                  }`}
                >
                  {cardType === 'CHANCE' ? (
                    <>
                      <Sparkles className="w-5 h-5" /> Thẻ Cơ Hội
                    </>
                  ) : (
                    <>
                      <Gift className="w-5 h-5" /> Thẻ Khí Vận
                    </>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsModalMinimized(true)}
                    title="Thu gọn để xem bàn cờ"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-[#efeae0] transition-colors cursor-pointer"
                  >
                    <Minimize2 className="w-4 h-4" />
                  </button>
                  {currentTurnId === currentPlayerId && !isSpectator && (
                    <button
                      type="button"
                      onClick={handleAcknowledgeCard}
                      title="Xác nhận thẻ và tiếp tục"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-[#efeae0] transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div
                className={`${
                  isShortScreen ? 'p-3 space-y-2' : 'p-5 space-y-3.5'
                } overflow-y-auto custom-scrollbar flex-1 min-h-0`}
              >
                {showMemeImg && (
                  <img
                    src={reaction.imageSrc}
                    alt={reaction.mood}
                    onError={() => setFailedCardImgSrc(reaction.imageSrc)}
                    className={`${
                      isShortScreen ? 'w-20 h-20' : 'w-28 h-28'
                    } object-cover mx-auto rounded-xl border-2 border-slate-900 select-none pointer-events-none shadow-[0_3px_0_rgba(15,23,42,0.2)]`}
                  />
                )}

                {reaction.badgeText && (
                  <div>
                    <span
                      className={`inline-flex items-center px-3 py-1 rounded-full border-2 font-display font-black text-xs tracking-wide shadow-[0_2px_0_rgba(15,23,42,0.12)] ${
                        badgeClassMap[reaction.badgeTone]
                      }`}
                    >
                      {reaction.badgeText}
                    </span>
                  </div>
                )}

                <div className="bg-inset-well p-4 rounded-xl text-sm font-extrabold leading-relaxed text-slate-800 italic">
                  &ldquo;{activeCard.text}&rdquo;
                </div>

                {reaction.subtitle && (
                  <p className="text-xs font-bold text-slate-600 leading-snug px-1">
                    {reaction.subtitle}
                  </p>
                )}

                {currentTurnId === currentPlayerId && !isSpectator ? (
                  <button
                    onClick={handleAcknowledgeCard}
                    className={`btn-3d-base ${buttonToneClass} w-full py-3.5 text-sm flex items-center justify-center gap-2`}
                  >
                    <Check className="w-4 h-4" /> {reaction.buttonLabel}
                  </button>
                ) : (
                  <div className="text-slate-500 italic text-xs font-semibold pt-1">
                    Đang chờ {currentTurnName} xác nhận...
                  </div>
                )}
              </div>
            </div>
          </FlyingCardModal>
        );
      })()}

      {/* ── Tax Deduction Modal (Thuế Thu Nhập / Thuế Xa Xỉ) ───────────────── */}
      {taxPopup && (() => {
        const handleConfirmTax = () => {
          const next = taxPopup.nextTurnId;
          setTaxPopup(null);
          setWaitingForAction(false);
          if (next) {
            setCurrentTurnId(next);
            socketService.endTurn(testSessionId, next);
          }
          broadcastTabEvent({ type: 'GAME_STATE_SYNC', sessionId: testSessionId });
        };

        return (
          <div
            className={`absolute inset-0 z-[105] items-center justify-center bg-slate-950/60 backdrop-blur-sm p-2 sm:p-4 ${
              isModalMinimized ? 'hidden' : 'flex'
            }`}
          >
            <div className="bg-modal-tactile rounded-2xl max-w-sm w-full max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden text-center relative">
              <div
                className={`px-4 sm:px-6 ${
                  isShortScreen ? 'pt-3 pb-2' : 'pt-5 pb-3'
                } border-b border-[#e8e3d9] flex items-center justify-between gap-2 shrink-0`}
              >
                <div className="text-slate-900 font-display font-bold text-lg flex items-center gap-2 min-w-0">
                  <Coins className="w-5 h-5 text-red-600 shrink-0" />
                  <span className="truncate">{taxPopup.title}</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsModalMinimized(true)}
                    title="Thu gọn để xem bàn cờ"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-[#efeae0] transition-colors cursor-pointer"
                  >
                    <Minimize2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmTax}
                    title="Xác nhận nộp thuế và đóng lượt"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-[#efeae0] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div
                className={`${
                  isShortScreen ? 'p-3.5' : 'p-6'
                } overflow-y-auto custom-scrollbar flex-1 min-h-0`}
              >
                <img
                  src="/images/cry.jpg"
                  alt="Nộp thuế"
                  className={`${
                    isShortScreen ? 'w-20 h-20 mb-2' : 'w-32 h-32 mb-3'
                  } object-contain mx-auto rounded-xl select-none pointer-events-none`}
                />
                <div
                  className={`bg-red-50 border border-red-200 rounded-xl ${
                    isShortScreen ? 'p-2.5 mb-3' : 'p-4 mb-5'
                  } text-center`}
                >
                  <div className="text-red-700 text-xs font-bold uppercase tracking-wider mb-1">Số tiền thuế phải nộp</div>
                  <div className={`text-red-600 font-display font-black ${isShortScreen ? 'text-2xl' : 'text-3xl'}`}>-${taxPopup.amount}</div>
                </div>
                <button
                  onClick={handleConfirmTax}
                  className={`btn-3d-base btn-3d-ruby w-full ${
                    isShortScreen ? 'py-2.5 text-sm' : 'py-3.5 text-base'
                  } flex items-center justify-center gap-2`}
                >
                  <Check className="w-5 h-5" /> ĐÃ HIỂU, ĐÓNG LƯỢT
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Jail Options Modal ────────────────────────────────────────────── */}
      {isJailModalOpen && (
        <div
          className={`absolute inset-0 z-[100] items-center justify-center bg-slate-950/60 backdrop-blur-sm p-2 sm:p-4 ${
            isModalMinimized ? 'hidden' : 'flex'
          }`}
        >
          <div className="bg-modal-tactile rounded-2xl max-w-sm w-full max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden text-center relative">
            <div
              className={`px-4 sm:px-6 ${
                isShortScreen ? 'pt-3 pb-2' : 'pt-5 pb-3'
              } border-b border-[#e8e3d9] flex items-center justify-between gap-2 shrink-0`}
            >
              <div className="text-red-700 font-display font-bold text-lg flex items-center gap-2">
                <ShieldAlert className="w-5 h-5" /> Đang ở tù
              </div>
              <button
                type="button"
                onClick={() => setIsModalMinimized(true)}
                title="Thu gọn để xem bàn cờ"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-[#efeae0] transition-colors cursor-pointer shrink-0"
              >
                <Minimize2 className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto custom-scrollbar flex-1 min-h-0">
              <div className={`px-4 sm:px-6 ${isShortScreen ? 'pt-2.5 pb-1' : 'pt-4 pb-2'} flex flex-col items-center`}>
                <img
                  src="/images/jail.jpg"
                  alt="Đang ở tù"
                  className={`${isShortScreen ? 'w-20 h-20 mb-1.5' : 'w-32 h-32 mb-2'} object-contain rounded-xl select-none pointer-events-none`}
                />
                <p className="text-slate-600 text-xs sm:text-sm font-bold text-center">
                  Bạn muốn thoát tù bằng cách nào?
                </p>
              </div>
              <div className={`px-4 sm:px-6 ${isShortScreen ? 'pb-3.5 pt-2' : 'pb-6 pt-3'}`}>
                <div className={`flex flex-col ${isShortScreen ? 'gap-2' : 'gap-3'}`}>
                  <button onClick={handlePayJailFine} disabled={currentTurnBalance < 50} className={`btn-3d-base btn-3d-emerald w-full ${isShortScreen ? 'py-2.5 text-sm' : 'py-3.5 text-base'} flex items-center justify-center gap-2`}>
                    <Coins className="w-5 h-5 text-white" /> ĐÓNG PHẠT $50
                  </button>
                  {currentTurnPlayer?.getOutOfJailFreeCards > 0 && (
                    <button onClick={handleUseJailCard} className={`btn-3d-base btn-3d-gold w-full ${isShortScreen ? 'py-2.5 text-sm' : 'py-3.5 text-base'} flex items-center justify-center gap-2`}>
                      <Sparkles className="w-5 h-5" /> DÙNG THẺ MIỄN VÀO TÙ
                    </button>
                  )}
                  <button onClick={handleRollForJail} className={`btn-3d-base btn-3d-slate w-full ${isShortScreen ? 'py-2.5 text-sm' : 'py-3.5 text-base'} flex items-center justify-center gap-2`}>
                    <Dices className="w-5 h-5 text-slate-700" /> TUNG XÚC XẮC ĐÔI
                  </button>
                </div>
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

        const colorLabelMap: Record<string, string> = {
          BROWN: 'Nâu', LIGHT_BLUE: 'Xanh Nhạt', PINK: 'Hồng',
          ORANGE: 'Cam', RED: 'Đỏ', YELLOW: 'Vàng',
          GREEN: 'Xanh Lá', DARK_BLUE: 'Xanh Đậm',
        };
        const colorLabel = cell.color ? colorLabelMap[cell.color] || cell.color : null;

        const mortgageValue = Math.floor((cell.price || 0) / 2);
        const unmortgageCost = Math.ceil((mortgageValue * 11) / 10);
        const modalOwnerRollCount = myPlayer?.rollCount ?? 0;
        const modalRemainingCooldownRolls =
          details?.isMortgaged && details.mortgagedAtRoll !== null && details.mortgagedAtRoll !== undefined
            ? Math.max(0, 2 - (modalOwnerRollCount - details.mortgagedAtRoll))
            : 0;

        const isDetailsExpanded = showPropertyDetails || (isOpponentLand && rentPaidThisTurn > 0);
        const isMyActionTurn = currentTurnId === currentPlayerId && !isSpectator;

        // Xác định handler đóng nhanh (X) chỉ cho các trường hợp KHÔNG có lựa chọn nhánh
        const quickCloseHandler = !isMyActionTurn
          ? null
          : isOpponentLand
            ? handleAcknowledgeRent
            : isMyLand && (['RAILROAD', 'UTILITY'].includes(cell.type) || (details?.hotels || 0) > 0)
              ? handleSkipUpgrade
              : null;

        // Tính chi phí dự kiến để hiển thị badge Số dư & Số dư còn lại khi Mua đất / Nâng cấp / Chuộc đất
        const projectedActionCost: { label: string; cost: number } | null = !isMyActionTurn
          ? null
          : isForSale
            ? { label: 'Sau khi mua', cost: cell.price ?? 0 }
            : isMyLand && cell.type === 'PROPERTY' && details?.isMortgaged
              ? { label: 'Sau khi chuộc', cost: unmortgageCost }
              : isMyLand && cell.type === 'PROPERTY' && !details?.isMortgaged && (details?.hotels || 0) === 0
                ? { label: 'Sau khi xây', cost: cell.housePrice || 50 }
                : null;
        const projectedRemainingBalance = projectedActionCost
          ? currentTurnBalance - projectedActionCost.cost
          : null;

        // ── Popup nộp tiền tô (đất đối thủ, không thế chấp): bố cục tối giản, meme khóc làm điểm nhấn ──
        const isRentDue = isOpponentLand && !details?.isMortgaged && rentPaidThisTurn > 0;
        if (isRentDue) {
          const rentOwner = players.find((p) => p.id === ownerId) ?? null;
          const rentProperty = (rentOwner?.properties || []).find((pr: any) => pr.position === cell.position) ?? null;
          const tierRaw = getCurrentRentInfo(cell, rentOwner, rentProperty).label;
          const tierParen = tierRaw.match(/\(([^)]+)\)/)?.[1];
          const tierLabel =
            cell.type === 'RAILROAD'
              ? (tierParen ? tierParen.replace(/ga$/i, 'Ga tàu') : 'Ga tàu')
              : cell.type === 'UTILITY'
                ? (tierParen ? `Tiện ích · ${tierParen}` : 'Tiện ích')
                : (tierParen ?? 'Tô gốc');
          const balanceAfterRent = currentTurnBalance - rentPaidThisTurn;

          const detailRows: Array<{ label: string; value: number | undefined; accent?: boolean }> =
            cell.type === 'PROPERTY'
              ? [
                  { label: 'Tô gốc', value: cell.baseRent },
                  { label: 'Đủ bộ màu', value: cell.rentWithColorSet },
                  { label: '1 nhà', value: cell.rent1House },
                  { label: '2 nhà', value: cell.rent2Houses },
                  { label: '3 nhà', value: cell.rent3Houses },
                  { label: '4 nhà', value: cell.rent4Houses },
                  { label: 'Khách sạn', value: cell.rentHotel },
                ]
              : cell.type === 'RAILROAD'
                ? [
                    { label: '1 ga tàu', value: 25 },
                    { label: '2 ga tàu', value: 50 },
                    { label: '3 ga tàu', value: 100 },
                    { label: '4 ga tàu', value: 200 },
                  ]
                : [
                    { label: '1 công ty (× xúc xắc)', value: 4 },
                    { label: '2 công ty (× xúc xắc)', value: 10 },
                  ];

          return (
            <div
              className={`absolute inset-0 z-[100] items-center justify-center p-2 sm:p-4 ${
                isMyActionTurn
                  ? 'bg-slate-950/60 backdrop-blur-sm'
                  : 'pointer-events-none'
              } ${isModalMinimized ? 'hidden' : 'flex'}`}
            >
              <div
                className={`bg-modal-tactile rounded-2xl w-full max-w-sm max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden relative pointer-events-auto ${
                  !isMyActionTurn ? 'shadow-[0_24px_48px_rgba(15,23,42,0.22)]' : ''
                }`}
              >
                <div
                  className={`${
                    isShortScreen ? 'px-4 py-3 space-y-2' : 'px-6 pt-5 pb-6 space-y-3'
                  } overflow-y-auto custom-scrollbar flex-1 min-h-0`}
                >
                  {/* Header mảnh: nhãn loại ô + thu gọn + đóng */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-slate-500 font-bold text-xs uppercase tracking-widest flex items-center gap-1 min-w-0">
                      {cell.type === 'UTILITY' ? <><Zap className="w-3.5 h-3.5 text-amber-500 inline shrink-0" /> Công Ty Tiện Ích</> : cell.type === 'RAILROAD' ? <><Train className="w-3.5 h-3.5 text-cyan-600 inline shrink-0" /> Ga Tàu</> : <><Building2 className="w-3.5 h-3.5 text-emerald-600 inline shrink-0" /> Khu Đất</>}
                      {colorLabel && <span className="ml-2 text-slate-400 truncate">· {colorLabel}</span>}
                    </div>
                    <div className="flex items-center gap-1 shrink-0 -mr-1">
                      <button
                        type="button"
                        onClick={() => setIsModalMinimized(true)}
                        title="Thu gọn để xem bàn cờ"
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-[#efe7d6] transition-colors cursor-pointer"
                      >
                        <Minimize2 className="w-4 h-4" />
                      </button>
                      {quickCloseHandler && (
                        <button
                          type="button"
                          onClick={quickCloseHandler}
                          title="Xác nhận và đóng lượt"
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-[#efe7d6] transition-colors cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Meme khóc làm điểm nhấn chính */}
                  <div className="flex justify-center">
                    <img
                      src="/images/cry.jpg"
                      alt="Bị thu tô"
                      className={`animate-meme-bounce ${
                        isShortScreen ? 'w-32 h-24' : 'w-48 h-36'
                      } object-cover rounded-2xl shadow-[0_6px_14px_rgba(15,23,42,0.22)] select-none pointer-events-none`}
                    />
                  </div>

                  {/* Thông tin cốt lõi */}
                  <div className="text-center space-y-1">
                    <div
                      className={`font-display font-black ${
                        isShortScreen ? 'text-lg' : 'text-2xl'
                      } text-amber-600 drop-shadow-sm truncate`}
                    >
                      {cell.name}
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-slate-600">
                      Nộp tô cho <span className="text-red-600">{ownerName}</span>
                    </div>
                    <div>
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#efe7d6] text-slate-600 text-[10px] font-extrabold uppercase tracking-wider">
                        {tierLabel}
                      </span>
                    </div>
                    <div
                      className={`font-display font-black ${
                        isShortScreen ? 'text-3xl' : 'text-5xl'
                      } leading-tight text-red-700 pt-0.5`}
                    >
                      -${rentPaidThisTurn.toLocaleString()}
                    </div>
                    <div className="text-xs font-bold text-slate-500 flex items-center justify-center gap-1">
                      <Wallet className="w-3.5 h-3.5 text-slate-400" />
                      Số dư còn lại sau khi nộp:{' '}
                      <strong className={`font-display font-black ${balanceAfterRent >= 0 ? 'text-slate-800' : 'text-red-600'}`}>
                        ${balanceAfterRent.toLocaleString()}
                      </strong>
                    </div>
                  </div>

                  {/* Toggle chi tiết (ẩn mặc định) */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowPropertyDetails(!showPropertyDetails)}
                      className="mx-auto flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold text-slate-500 hover:text-slate-800 hover:bg-[#efe7d6] transition-colors cursor-pointer"
                    >
                      {showPropertyDetails ? (
                        <><ChevronUp className="w-3.5 h-3.5" /> Ẩn chi tiết</>
                      ) : (
                        <><ChevronDown className="w-3.5 h-3.5" /> Xem chi tiết bảng tô</>
                      )}
                    </button>

                    {showPropertyDetails && (
                      <div className="mt-2 bg-inset-well rounded-xl px-3.5 py-2.5 text-xs">
                        <div className="flex justify-between items-center pb-1.5 mb-1 border-b border-dashed border-[#d6cbb5]">
                          <span className="text-slate-500 font-bold uppercase tracking-wider">Giá niêm yết</span>
                          <span className="font-display font-black text-emerald-700 text-base">${cell.price}</span>
                        </div>
                        {detailRows
                          .filter((row) => row.value !== undefined)
                          .map((row) => {
                            const isHit = row.value === rentPaidThisTurn;
                            return (
                              <div
                                key={row.label}
                                className={`flex justify-between items-center py-0.5 px-1.5 rounded-md ${
                                  isHit ? 'bg-red-100 text-red-700 font-black' : 'text-slate-700 font-semibold'
                                }`}
                              >
                                <span>{row.label}</span>
                                <span className="font-display font-black">${row.value}</span>
                              </div>
                            );
                          })}
                        {cell.type === 'PROPERTY' && (
                          <div className="flex justify-between items-center pt-1.5 mt-1 border-t border-dashed border-[#d6cbb5] text-slate-500 font-semibold">
                            <span>Giá xây nhà</span>
                            <span className="font-display font-black text-amber-700">${cell.housePrice || 50}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Nút hành động chính */}
                  {currentTurnId === currentPlayerId && !isSpectator ? (
                    <button
                      onClick={handleAcknowledgeRent}
                      className={`btn-3d-base btn-3d-ruby w-full ${
                        isShortScreen ? 'py-2.5 text-sm' : 'py-4 text-base'
                      } flex items-center justify-center gap-2`}
                    >
                      <Check className="w-5 h-5 text-white" /> ĐÃ HIỂU, ĐÓNG LƯỢT
                    </button>
                  ) : (
                    <div className="text-slate-500 italic text-center text-xs font-medium">
                      Đang chờ {currentTurnName} trả tiền...
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        }

        return (
          <div
            className={`absolute inset-0 z-[100] items-center justify-center p-2 sm:p-4 ${
              isMyActionTurn
                ? 'bg-slate-950/60 backdrop-blur-sm'
                : 'pointer-events-none'
            } ${isModalMinimized ? 'hidden' : 'flex'}`}
          >
            <div
              className={`bg-modal-tactile rounded-2xl w-full max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden relative transition-all duration-200 pointer-events-auto ${
                isDetailsExpanded ? 'max-w-lg' : 'max-w-sm'
              } ${!isMyActionTurn ? 'shadow-[0_24px_48px_rgba(15,23,42,0.22)]' : ''}`}
            >
              <div
                className={`${
                  isShortScreen ? 'p-4 space-y-2.5' : 'p-6 space-y-4'
                } overflow-y-auto custom-scrollbar flex-1 min-h-0`}
              >
                {/* Header */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="text-slate-500 font-bold text-xs uppercase tracking-widest flex items-center gap-1 min-w-0">
                      {cell.type === 'UTILITY' ? <><Zap className="w-3.5 h-3.5 text-amber-500 inline shrink-0" /> Công Ty Tiện Ích</> : cell.type === 'RAILROAD' ? <><Train className="w-3.5 h-3.5 text-cyan-600 inline shrink-0" /> Ga Tàu</> : <><Building2 className="w-3.5 h-3.5 text-emerald-600 inline shrink-0" /> Khu Đất</>}
                      {colorLabel && <span className="ml-2 text-slate-400 truncate">· {colorLabel}</span>}
                    </div>
                    <div className="flex items-center gap-1 shrink-0 -mr-1">
                      <button
                        type="button"
                        onClick={() => setIsModalMinimized(true)}
                        title="Thu gọn để xem bàn cờ"
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-[#efe7d6] transition-colors cursor-pointer"
                      >
                        <Minimize2 className="w-4 h-4" />
                      </button>
                      {quickCloseHandler && (
                        <button
                          type="button"
                          onClick={quickCloseHandler}
                          title="Xác nhận và đóng lượt"
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-[#efe7d6] transition-colors cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="font-display font-black text-2xl text-amber-600 drop-shadow-sm truncate">{cell.name}</div>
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
                    {isDetailsExpanded ? <><ChevronUp className="w-3.5 h-3.5" /> Ẩn chi tiết</> : <><ChevronDown className="w-3.5 h-3.5" /> Xem bảng giá tô</>}
                  </button>

                  {isDetailsExpanded && (
                    <div className="bg-inset-well p-3 rounded-xl mt-2 space-y-2">
                      {/* PROPERTY: 3 hàng ngang cân đối thay cho 9 dòng dọc */}
                      {cell.type === 'PROPERTY' && (() => {
                        const getTileClass = (val: number | undefined, accentAmber = false) => {
                          const isHit = isOpponentLand && rentPaidThisTurn > 0 && val === rentPaidThisTurn;
                          if (isHit) {
                            return 'rounded-lg px-2 py-1.5 text-center bg-red-100 border-2 border-red-500 text-red-700 shadow-[0_2px_0_rgba(220,38,38,0.25)]';
                          }
                          return `rounded-lg px-2 py-1.5 text-center bg-[#fffdf7] border border-[#d6cbb5] ${
                            accentAmber ? 'text-amber-700' : 'text-slate-800'
                          }`;
                        };

                        return (
                          <>
                            {/* Hàng 1: Tô gốc & Bộ màu */}
                            <div className="grid grid-cols-2 gap-2">
                              <div className={getTileClass(cell.baseRent)}>
                                <div className="text-[10px] font-bold uppercase tracking-wide opacity-75">Tô gốc</div>
                                <div className="font-display font-black text-sm">${cell.baseRent}</div>
                              </div>
                              {cell.rentWithColorSet && (
                                <div className={getTileClass(cell.rentWithColorSet, true)}>
                                  <div className="text-[10px] font-bold uppercase tracking-wide opacity-75">Đủ bộ màu</div>
                                  <div className="font-display font-black text-sm">${cell.rentWithColorSet}</div>
                                </div>
                              )}
                            </div>

                            {/* Hàng 2: 1 đến 4 nhà nằm ngang */}
                            <div className="grid grid-cols-4 gap-1.5">
                              {[
                                { label: '1 nhà', val: cell.rent1House },
                                { label: '2 nhà', val: cell.rent2Houses },
                                { label: '3 nhà', val: cell.rent3Houses },
                                { label: '4 nhà', val: cell.rent4Houses },
                              ].map((tier) =>
                                tier.val !== undefined ? (
                                  <div key={tier.label} className={getTileClass(tier.val)}>
                                    <div className="text-[10px] font-bold opacity-75">{tier.label}</div>
                                    <div className="font-display font-black text-sm">${tier.val}</div>
                                  </div>
                                ) : null
                              )}
                            </div>

                            {/* Hàng 3: Khách sạn + Giá xây nhà + Thế chấp */}
                            <div className="grid grid-cols-3 gap-1.5 pt-1.5 border-t border-dashed border-[#d6cbb5]">
                              {cell.rentHotel && (
                                <div className={getTileClass(cell.rentHotel, true)}>
                                  <div className="text-[10px] font-bold opacity-75">Khách sạn</div>
                                  <div className="font-display font-black text-sm">${cell.rentHotel}</div>
                                </div>
                              )}
                              <div className="rounded-lg px-2 py-1.5 text-center bg-[#faf6ec] border border-[#d6cbb5]">
                                <div className="text-[10px] font-bold text-slate-500">Xây nhà</div>
                                <div className="font-display font-black text-sm text-amber-700">
                                  ${cell.housePrice || 50}
                                </div>
                              </div>
                              <div className="rounded-lg px-2 py-1.5 text-center bg-[#faf6ec] border border-[#d6cbb5]">
                                <div className="text-[10px] font-bold text-slate-500">Thế chấp</div>
                                <div className="font-display font-black text-sm text-slate-700">${mortgageValue}</div>
                              </div>
                            </div>
                          </>
                        );
                      })()}

                      {/* RAILROAD: 4 mức tô nằm gọn trên 1 hàng ngang */}
                      {cell.type === 'RAILROAD' && (
                        <>
                          <div className="grid grid-cols-4 gap-1.5">
                            {[
                              { label: '1 ga', val: 25 },
                              { label: '2 ga', val: 50 },
                              { label: '3 ga', val: 100 },
                              { label: '4 ga', val: 200 },
                            ].map((tier) => {
                              const isHit = isOpponentLand && rentPaidThisTurn > 0 && tier.val === rentPaidThisTurn;
                              return (
                                <div
                                  key={tier.label}
                                  className={`rounded-lg px-2 py-1.5 text-center ${
                                    isHit
                                      ? 'bg-red-100 border-2 border-red-500 text-red-700'
                                      : 'bg-[#fffdf7] border border-[#d6cbb5] text-slate-800'
                                  }`}
                                >
                                  <div className="text-[10px] font-bold opacity-75">{tier.label}</div>
                                  <div className="font-display font-black text-sm">${tier.val}</div>
                                </div>
                              );
                            })}
                          </div>
                          <div className="flex justify-between items-center text-xs px-1 pt-1 border-t border-dashed border-[#d6cbb5]">
                            <span className="font-bold text-slate-500">Giá thế chấp</span>
                            <span className="font-display font-black text-slate-800">${mortgageValue}</span>
                          </div>
                        </>
                      )}

                      {/* UTILITY: 1 hàng ngang gồm 2 hệ số & thế chấp */}
                      {cell.type === 'UTILITY' && (
                        <div className="grid grid-cols-3 gap-1.5">
                          {[
                            { label: '1 công ty', mult: 4, text: 'Xúc xắc × 4' },
                            { label: '2 công ty', mult: 10, text: 'Xúc xắc × 10' },
                          ].map((tier) => {
                            const isHit =
                              isOpponentLand &&
                              (utilityRollPending?.multiplier === tier.mult ||
                                (utilityRollResult?.total &&
                                  utilityRollResult.amount / utilityRollResult.total === tier.mult));
                            return (
                              <div
                                key={tier.label}
                                className={`rounded-lg px-2 py-1.5 text-center ${
                                  isHit
                                    ? 'bg-red-100 border-2 border-red-500 text-red-700'
                                    : 'bg-[#fffdf7] border border-[#d6cbb5] text-slate-800'
                                }`}
                              >
                                <div className="text-[10px] font-bold opacity-75">{tier.label}</div>
                                <div className="font-display font-black text-xs mt-0.5">{tier.text}</div>
                              </div>
                            );
                          })}
                          <div className="rounded-lg px-2 py-1.5 text-center bg-[#faf6ec] border border-[#d6cbb5]">
                            <div className="text-[10px] font-bold text-slate-500">Thế chấp</div>
                            <div className="font-display font-black text-sm text-slate-700">${mortgageValue}</div>
                          </div>
                        </div>
                      )}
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
                {isOpponentLand && !details?.isMortgaged && rentPaidThisTurn > 0 && (
                  <div className="bg-red-50 border-2 border-red-400 rounded-2xl px-4 py-3 flex items-center justify-center gap-4">
                    <img
                      src="/images/cry.jpg"
                      alt="Bị thu tô"
                      className="w-16 h-16 rounded-xl object-cover border-2 border-red-300 shrink-0 select-none pointer-events-none"
                    />
                    <div className="text-left">
                      <div className="text-red-800 text-[11px] font-extrabold uppercase tracking-wider">
                        Tiền tô phải nộp
                      </div>
                      <div className="text-red-600 font-display font-black text-3xl leading-tight">
                        -${rentPaidThisTurn}
                      </div>
                    </div>
                  </div>
                )}

                {/* Badge số dư hiện tại & số dư còn lại dự kiến khi Mua đất / Nâng cấp / Chuộc đất */}
                {projectedActionCost && projectedRemainingBalance !== null && (
                  <div className="bg-inset-well rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-bold">
                    <span className="flex items-center gap-1.5 text-slate-700">
                      <Wallet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span>Số dư:</span>
                      <strong className="font-display font-black text-slate-900">
                        ${currentTurnBalance.toLocaleString()}
                      </strong>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-lg border font-display font-black ${
                        projectedRemainingBalance >= 0
                          ? 'bg-emerald-100 border-emerald-500 text-emerald-800'
                          : 'bg-red-100 border-red-400 text-red-700'
                      }`}
                    >
                      {projectedActionCost.label}: {projectedRemainingBalance >= 0 ? `$${projectedRemainingBalance.toLocaleString()}` : `Thiếu $${Math.abs(projectedRemainingBalance).toLocaleString()}`}
                    </span>
                  </div>
                )}

                {/* === ACTIONS === */}
                {/* For sale */}
                {isForSale && currentTurnId === currentPlayerId && !isSpectator && (
                  <div className="flex gap-3 pt-2">
                    <button onClick={handleSkipProperty} disabled={isBuyingProperty} className="btn-3d-base btn-3d-slate flex-1 py-3.5 text-sm disabled:opacity-50">BỎ QUA</button>
                    <button
                      onClick={handleBuyProperty}
                      disabled={isBuyingProperty || currentTurnBalance < (cell.price ?? 0)}
                      className="btn-3d-base btn-3d-emerald flex-1 py-3.5 text-sm flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >{isBuyingProperty ? 'ĐANG MUA...' : currentTurnBalance < (cell.price ?? 0) ? 'KHÔNG ĐỦ TIỀN' : <><ShoppingCart className="w-4 h-4" /> MUA NGAY</>}</button>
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
                      <button onClick={handleSkipUpgrade} disabled={isUpgradingProperty} className="btn-3d-base btn-3d-slate flex-1 py-3.5 text-sm disabled:opacity-50">BỎ QUA</button>
                      <button onClick={handleUpgradeProperty} disabled={isUpgradingProperty || currentTurnBalance < (cell.housePrice || 50) || (details?.hotels || 0) > 0} className="btn-3d-base btn-3d-gold flex-1 py-3.5 text-sm flex items-center justify-center gap-1 font-bold disabled:opacity-60">
                        {isUpgradingProperty ? 'ĐANG XÂY...' : (details?.hotels || 0) > 0 ? 'ĐÃ TỐI ĐA' : currentTurnBalance < (cell.housePrice || 50) ? 'KHÔNG ĐỦ TIỀN' : <><Home className="w-4 h-4 inline" /> XÂY NHÀ</>}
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

                {/* Opponent's land — pay rent or mortgaged (free) */}
                {isOpponentLand && (details?.isMortgaged || rentPaidThisTurn <= 0) && (
                  <div className="bg-emerald-50 border-2 border-emerald-400 rounded-2xl p-3 text-center">
                    <div className="text-emerald-800 text-xs font-extrabold uppercase tracking-wider">
                      {details?.isMortgaged ? 'Đất đang thế chấp — Miễn tiền tô!' : 'Không cần nộp tiền tô'}
                    </div>
                  </div>
                )}
                {isOpponentLand && currentTurnId === currentPlayerId && !isSpectator && (
                  <button
                    onClick={handleAcknowledgeRent}
                    className={`btn-3d-base w-full py-4 text-base mt-2 flex items-center justify-center gap-2 ${
                      details?.isMortgaged || rentPaidThisTurn <= 0 ? 'btn-3d-emerald' : 'btn-3d-ruby'
                    }`}
                  >
                    <Coins className="w-5 h-5 text-white" />{' '}
                    {details?.isMortgaged || rentPaidThisTurn <= 0 ? 'TIẾP TỤC, ĐÓNG LƯỢT' : 'ĐÃ HIỂU, ĐÓNG LƯỢT'}
                  </button>
                )}
                {isOpponentLand && (currentTurnId !== currentPlayerId || isSpectator) && (
                  <div className="text-slate-500 italic text-center text-xs font-medium">
                    {details?.isMortgaged || rentPaidThisTurn <= 0
                      ? `Đang chờ ${currentTurnName} tiếp tục...`
                      : `Đang chờ ${currentTurnName} trả tiền...`}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}


      {/* ── Floating Hover Tooltip (nằm ngoài không gian 3D để chữ luôn sắc nét) ── */}
      {hoveredCell && !isDraggingBoard && !isMyBlockingModalVisible && (() => {
        const cell = boardData.find((c) => c.position === hoveredCell.position);
        if (!cell) return null;
        const { owner, property } = getCellOwnershipInfo(cell.position);
        const rentInfo = getCurrentRentInfo(cell, owner, property);
        const dotColorMap: Record<string, string> = {
          BROWN: 'bg-amber-800', LIGHT_BLUE: 'bg-sky-400', PINK: 'bg-pink-500',
          ORANGE: 'bg-orange-500', RED: 'bg-red-600', YELLOW: 'bg-yellow-400',
          GREEN: 'bg-emerald-600', DARK_BLUE: 'bg-blue-700',
        };
        const leftPos = typeof window !== 'undefined' ? Math.min(hoveredCell.x + 16, window.innerWidth - 260) : hoveredCell.x + 16;
        const topPos = typeof window !== 'undefined' ? Math.min(hoveredCell.y + 16, window.innerHeight - 120) : hoveredCell.y + 16;

        return (
          <div
            className="fixed z-[130] pointer-events-none bg-panel-tactile rounded-xl px-3.5 py-2.5 w-60"
            style={{ left: `${Math.max(12, leftPos)}px`, top: `${Math.max(12, topPos)}px` }}
          >
            <div className="flex items-center gap-2">
              {cell.color && (
                <span className={`w-3 h-3 rounded-full border border-slate-900 shrink-0 ${dotColorMap[cell.color] || 'bg-slate-400'}`} />
              )}
              <span className="font-display font-black text-sm text-slate-900 truncate">{cell.name}</span>
            </div>
            <div className="text-[11px] font-bold text-slate-600 mt-1">
              {['PROPERTY', 'RAILROAD', 'UTILITY'].includes(cell.type) ? (
                owner ? (
                  <span className={property?.isMortgaged ? 'text-red-600' : 'text-slate-700'}>
                    Chủ: <strong className="text-slate-950">{owner.user?.username || 'Ai đó'}</strong>
                    {property?.isMortgaged && ' · Thế chấp'}
                  </span>
                ) : (
                  <span className="text-emerald-700">Chưa có chủ</span>
                )
              ) : (
                <span className="text-slate-500">Ô đặc biệt</span>
              )}
            </div>
            {rentInfo.label && (
              <div className="text-xs font-extrabold text-amber-800 mt-1 bg-inset-well px-2 py-1 rounded-lg">
                {rentInfo.label}
              </div>
            )}
          </div>
        );
      })()}

      {/* ── Inspected Cell Modal (Tra cứu chi tiết ô đất — tách biệt với Property Modal lượt đi) ── */}
      {inspectedCell && !isMyBlockingModalVisible && (() => {
        const cell = inspectedCell;
        const { owner, property } = getCellOwnershipInfo(cell.position);
        const rentInfo = getCurrentRentInfo(cell, owner, property);
        const colorLabelMap: Record<string, string> = {
          BROWN: 'Nâu', LIGHT_BLUE: 'Xanh Nhạt', PINK: 'Hồng',
          ORANGE: 'Cam', RED: 'Đỏ', YELLOW: 'Vàng',
          GREEN: 'Xanh Lá', DARK_BLUE: 'Xanh Đậm',
        };
        const colorLabel = cell.color ? colorLabelMap[cell.color] || cell.color : null;
        const mortgageValue = Math.floor((cell.price || 0) / 2);

        return (
          <div
            className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/55 backdrop-blur-sm p-2 sm:p-4"
            onClick={() => setInspectedCell(null)}
          >
            <div
              className="bg-modal-tactile rounded-2xl max-w-sm w-full max-h-[calc(100dvh-16px)] flex flex-col overflow-hidden relative"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className={`${
                  isShortScreen ? 'p-4 space-y-3' : 'p-6 space-y-4'
                } overflow-y-auto custom-scrollbar flex-1 min-h-0`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="text-slate-500 font-bold text-xs uppercase tracking-widest flex items-center gap-1 min-w-0">
                      {cell.type === 'UTILITY' ? (
                        <><Zap className="w-3.5 h-3.5 text-amber-500 inline shrink-0" /> Công Ty Tiện Ích</>
                      ) : cell.type === 'RAILROAD' ? (
                        <><Train className="w-3.5 h-3.5 text-cyan-600 inline shrink-0" /> Ga Tàu</>
                      ) : cell.type === 'PROPERTY' ? (
                        <><Building2 className="w-3.5 h-3.5 text-emerald-600 inline shrink-0" /> Khu Đất</>
                      ) : (
                        <><Info className="w-3.5 h-3.5 text-sky-600 inline shrink-0" /> Ô Đặc Biệt</>
                      )}
                      {colorLabel && <span className="ml-2 text-slate-400 truncate">· {colorLabel}</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectedCell(null)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-[#efe7d6] transition-colors cursor-pointer shrink-0 -mr-1"
                      title="Đóng (Esc)"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="font-display font-black text-2xl text-amber-600">{cell.name}</div>
                </div>

                {['PROPERTY', 'RAILROAD', 'UTILITY'].includes(cell.type) ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                      {owner ? (
                        <span className="inline-flex items-center gap-1 bg-inset-well px-2.5 py-1 rounded-lg text-slate-800">
                          <Home className="w-3.5 h-3.5 text-emerald-600" />
                          Chủ sở hữu: <strong>{owner.user?.username || 'Ai đó'}</strong>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 bg-emerald-100 border border-emerald-400 px-2.5 py-1 rounded-lg text-emerald-800">
                          Chưa có chủ
                        </span>
                      )}
                      {property?.isMortgaged && (
                        <span className="inline-flex items-center gap-1 bg-red-100 border border-red-400 px-2.5 py-1 rounded-lg text-red-700">
                          <Lock className="w-3 h-3" /> Đang thế chấp
                        </span>
                      )}
                      {property && !property.isMortgaged && (property.houses > 0 || property.hotels > 0) && (
                        <span className="inline-flex items-center gap-1 bg-amber-100 border border-amber-400 px-2.5 py-1 rounded-lg text-amber-900">
                          {property.hotels > 0 ? `${property.hotels} Khách sạn` : `${property.houses} Nhà`}
                        </span>
                      )}
                    </div>

                    <div className="border-t-2 border-dashed border-[#d6cbb5] pt-3 space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">Giá niêm yết</span>
                        <span className="font-display font-black text-emerald-700 text-2xl">${cell.price}</span>
                      </div>

                      <div className="space-y-1.5 text-xs bg-inset-well p-3.5 rounded-xl">
                        {cell.type === 'PROPERTY' && (() => {
                          const rowCls = (val?: number) =>
                            owner && !property?.isMortgaged && rentInfo.highlightRow === val
                              ? 'flex justify-between bg-amber-200/80 text-amber-950 font-extrabold px-2 py-0.5 -mx-2 rounded-lg'
                              : 'flex justify-between text-slate-700';
                          return (
                            <>
                              <div className={rowCls(cell.baseRent)}><span className="text-slate-500">Tô gốc</span><span className="font-bold">${cell.baseRent}</span></div>
                              {cell.rentWithColorSet && <div className={rowCls(cell.rentWithColorSet)}><span className="text-slate-500">Tô đủ bộ màu</span><span className="font-bold text-amber-700">${cell.rentWithColorSet}</span></div>}
                              {cell.rent1House && <div className={rowCls(cell.rent1House)}><span className="text-slate-500">Tô (1 nhà)</span><span className="font-bold">${cell.rent1House}</span></div>}
                              {cell.rent2Houses && <div className={rowCls(cell.rent2Houses)}><span className="text-slate-500">Tô (2 nhà)</span><span className="font-bold">${cell.rent2Houses}</span></div>}
                              {cell.rent3Houses && <div className={rowCls(cell.rent3Houses)}><span className="text-slate-500">Tô (3 nhà)</span><span className="font-bold">${cell.rent3Houses}</span></div>}
                              {cell.rent4Houses && <div className={rowCls(cell.rent4Houses)}><span className="text-slate-500">Tô (4 nhà)</span><span className="font-bold">${cell.rent4Houses}</span></div>}
                              {cell.rentHotel && <div className={rowCls(cell.rentHotel)}><span className="text-slate-500">Tô (Khách sạn)</span><span className="font-bold text-amber-700">${cell.rentHotel}</span></div>}
                              <div className="flex justify-between border-t border-[#d6cbb5] pt-1.5 mt-1.5"><span className="text-slate-500">Giá xây nhà</span><span className="font-bold text-amber-700">${cell.housePrice || 50}</span></div>
                              <div className="flex justify-between"><span className="text-slate-500">Thế chấp (50%)</span><span className="font-bold text-slate-700">${mortgageValue}</span></div>
                            </>
                          );
                        })()}

                        {cell.type === 'RAILROAD' && (() => {
                          const rowCls = (val: number) =>
                            owner && !property?.isMortgaged && rentInfo.highlightRow === val
                              ? 'flex justify-between bg-amber-200/80 text-amber-950 font-extrabold px-2 py-0.5 -mx-2 rounded-lg'
                              : 'flex justify-between text-slate-700';
                          return (
                            <>
                              <div className={rowCls(25)}><span className="text-slate-500">Tô (1 ga)</span><span className="font-bold">$25</span></div>
                              <div className={rowCls(50)}><span className="text-slate-500">Tô (2 ga)</span><span className="font-bold">$50</span></div>
                              <div className={rowCls(100)}><span className="text-slate-500">Tô (3 ga)</span><span className="font-bold">$100</span></div>
                              <div className={rowCls(200)}><span className="text-slate-500">Tô (4 ga)</span><span className="font-bold text-amber-700">$200</span></div>
                              <div className="flex justify-between border-t border-[#d6cbb5] pt-1.5 mt-1.5"><span className="text-slate-500">Thế chấp (50%)</span><span className="font-bold text-slate-700">${mortgageValue}</span></div>
                            </>
                          );
                        })()}

                        {cell.type === 'UTILITY' && (() => {
                          const rowCls = (val: number) =>
                            owner && !property?.isMortgaged && rentInfo.highlightRow === val
                              ? 'flex justify-between bg-amber-200/80 text-amber-950 font-extrabold px-2 py-0.5 -mx-2 rounded-lg'
                              : 'flex justify-between text-slate-700';
                          return (
                            <>
                              <div className={rowCls(4)}><span className="text-slate-500">Tô (1 công ty)</span><span className="font-bold">xúc xắc × 4</span></div>
                              <div className={rowCls(10)}><span className="text-slate-500">Tô (2 công ty)</span><span className="font-bold text-amber-700">xúc xắc × 10</span></div>
                              <div className="flex justify-between border-t border-[#d6cbb5] pt-1.5 mt-1.5"><span className="text-slate-500">Thế chấp (50%)</span><span className="font-bold text-slate-700">${mortgageValue}</span></div>
                            </>
                          );
                        })()}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="bg-inset-well rounded-xl p-4 text-sm font-bold text-slate-700">
                    {rentInfo.label || 'Ô sự kiện đặc biệt trên bàn cờ.'}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Banner cười vui khi nhận tiền tô / dịch vụ từ người chơi khác */}
      {laughBanner && (
        <div
          className={`absolute ${
            isShortScreen ? 'top-2' : 'top-5'
          } left-1/2 -translate-x-1/2 z-[125] pointer-events-none max-w-[calc(100vw-24px)]`}
        >
          <div
            key={laughBanner.id}
            className={`bg-modal-tactile animate-toast-pop rounded-2xl ${
              isShortScreen ? 'px-3 py-1.5 gap-2' : 'px-4 py-2.5 gap-3'
            } flex items-center bg-emerald-50 border-emerald-700`}
          >
            <img
              src="/images/laugh.jpg"
              alt="Nhận tiền từ người chơi khác"
              className={`${
                isShortScreen ? 'w-9 h-9' : 'w-12 h-12'
              } rounded-xl object-cover border-2 border-emerald-700 shrink-0`}
            />
            <div className="text-left min-w-0">
              <div className="text-xs font-extrabold text-slate-800 truncate">
                {laughBanner.text}
              </div>
              <div
                className={`font-display font-black ${
                  isShortScreen ? 'text-base' : 'text-xl'
                } text-emerald-700 leading-tight`}
              >
                +${laughBanner.amount.toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Thanh thông báo đơn duy nhất — không bao giờ chồng lớp */}
      {liveToast && (
        <div
          className={`absolute ${
            isShortScreen ? 'top-2' : 'top-5'
          } left-1/2 -translate-x-1/2 z-[120] pointer-events-none max-w-[calc(100vw-24px)]`}
        >
          <div
            key={liveToast.id}
            className={`bg-toast-tactile animate-toast-pop ${
              isShortScreen ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-sm'
            } rounded-xl flex items-center gap-2 font-bold truncate ${
              liveToast.type === 'success'
                ? 'bg-emerald-600 text-white'
                : liveToast.type === 'warning'
                  ? 'bg-amber-400 text-slate-950'
                  : liveToast.type === 'error'
                    ? 'bg-red-600 text-white'
                    : 'bg-[#fffdf7] text-slate-900'
            }`}
          >
            <span className="shrink-0">
              {liveToast.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-white" />
              ) : liveToast.type === 'warning' ? (
                <AlertTriangle className="w-4 h-4 text-slate-950" />
              ) : liveToast.type === 'error' ? (
                <XCircle className="w-4 h-4 text-white" />
              ) : (
                <Info className="w-4 h-4 text-sky-600" />
              )}
            </span>
            <div className="truncate">{liveToast.message}</div>
          </div>
        </div>
      )}

      {/* Ngăn kéo 2 tab Chat Real-Time | Nhật ký ở góc dưới trái */}
      <ActivityLogPanel
        compact={isCompactHud}
        logs={activityLogs}
        chatMessages={chatMessages}
        players={players}
        currentPlayerId={currentPlayerId}
        isOpen={isLogOpen}
        activeTab={activeDrawerTab}
        unreadLogCount={unreadLogCount}
        unreadChatCount={unreadChatCount}
        hasUnreadMention={hasUnreadMention}
        typingUsernames={Object.values(typingUsers)}
        onToggle={() => {
          setIsLogOpen((prev) => {
            const next = !prev;
            if (next) {
              if (activeDrawerTab === 'chat') {
                setUnreadChatCount(0);
                setHasUnreadMention(false);
              } else {
                setUnreadLogCount(0);
              }
            }
            return next;
          });
        }}
        onSelectTab={(tab) => {
          setActiveDrawerTab(tab);
          if (tab === 'chat') {
            setUnreadChatCount(0);
            setHasUnreadMention(false);
          } else {
            setUnreadLogCount(0);
          }
        }}
        onSendChat={async (text) => {
          const myName = myPlayer?.user?.username || 'Người chơi';
          return socketService.sendChatMessage(testSessionId, currentPlayerId, myName, text);
        }}
        onTypingChange={(isTyping) => {
          const myName = myPlayer?.user?.username || 'Người chơi';
          socketService.emitTyping(testSessionId, currentPlayerId, myName, isTyping);
        }}
      />


      <AuctionModal
        isOpen={isAuctionModalOpen}
        auctionData={auctionData}
        currentPlayerId={currentPlayerId}
        currentTurnId={currentTurnId}
        players={players}
        testSessionId={testSessionId}
        boardData={boardData}
        hidden={isModalMinimized}
        onMinimize={() => setIsModalMinimized(true)}
      />

      <BuyoutNegotiationModal
        buyoutOffer={buyoutOffer}
        negotiation={activeNegotiation}
        currentPlayerId={currentPlayerId}
        isSpectator={isSpectator}
        onInitiateBuyout={() => {
          void socketService
            .initiateBuyout(testSessionId, currentPlayerId)
            .then((res) => {
              if (!res.ok && res.error) pushEventLog(res.error, 'error');
            });
        }}
        onSkipBuyout={() => {
          void socketService
            .skipBuyout(testSessionId, currentPlayerId)
            .then((res) => {
              if (!res.ok && res.error) pushEventLog(res.error, 'error');
            });
        }}
        onRespondBuyout={(action, newPrice) => {
          void socketService
            .respondBuyout(testSessionId, currentPlayerId, action, newPrice)
            .then((res) => {
              if (!res.ok && res.error) pushEventLog(res.error, 'error');
            });
        }}
      />

      <GameOverModal isOpen={isGameOver} ranking={rankingData} />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />

      <TutorialPanel
        isOpen={isTutorialOpen}
        autoShowFirstTime={autoShowFirstTime}
        onClose={closeTutorial}
        onChangeAutoShow={setAutoShowPreference}
      />
      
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
          nonBlocking={
            !!dice3DData.moveData?.playerId &&
            dice3DData.moveData.playerId !== currentPlayerId
          }
          onComplete={handleDice3DComplete}
        />
      )}

      {/* Overlay khuyến nghị xoay ngang màn hình khi cầm điện thoại ở chiều dọc */}
      {isMobilePortrait && !portraitDismissed && (
        <div className="fixed inset-0 z-[175] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-5">
          <div className="bg-modal-tactile rounded-2xl max-w-xs w-full p-5 text-center flex flex-col items-center gap-3 shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-700">
              <Smartphone className="w-8 h-8 -rotate-90 transition-transform" />
            </div>
            <h3 className="font-display font-black text-lg text-slate-900 uppercase tracking-wide">
              Xoay ngang màn hình
            </h3>
            <p className="text-xs font-semibold text-slate-600 leading-relaxed">
              Xoay ngang điện thoại để quan sát toàn cảnh bàn cờ 3D rộng rãi và thao tác dễ nhất.
            </p>
            <button
              type="button"
              onClick={() => setPortraitDismissed(true)}
              className="btn-3d-base btn-3d-slate w-full py-2.5 px-3 text-xs mt-1"
            >
              Vẫn chơi ở màn hình dọc
            </button>
          </div>
        </div>
      )}

      {!isReady && <div className="absolute text-emerald-400 text-xl font-display font-bold animate-pulse">Summoning Monopoly Board...</div>}
    </div>
  );
}
