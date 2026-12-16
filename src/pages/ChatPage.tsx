import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  MoreVertical,
  Send,
  SkipForward,
  Volume2,
  VolumeX,
  Moon,
  Sun,
  Flag,
  Ban,
  LogOut,
  WifiOff,
  Bot,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { FirebaseSetupCard } from '../components/FirebaseSetupCard';
import { ReportModal } from '../components/ReportModal';
import { ConfirmModal } from '../components/ConfirmModal';
import { useApp } from '../context/AppContext';
import {
  ensureAnonymousSession,
  updatePresenceState,
} from '../services/presenceService';
import { leaveWaitingQueue, startHumanMatching } from '../services/matchingService';
import {
  endMatch,
  registerAiSessionInDb,
  sendMessage,
  setTypingState,
  subscribeMatch,
  subscribeMessages,
  updateLastRead,
} from '../services/chatService';
import { AiStrangerSession } from '../services/aiDemoService';
import { blockStranger, submitReport } from '../services/reportService';
import { playMatchConnectedSound, playMessageSound } from '../utils/sound';
import { formatTime, MAX_MESSAGE_LENGTH, sanitizeMessageText } from '../utils/formatters';
import type { AiPersona, ChatMessage, MatchRecord, MatchingPhase, ReportReason } from '../types/chat';

export function ChatPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    firebaseReady,
    authError,
    rtdbConnected,
    onlineCount,
    rulesAccepted,
    soundEnabled,
    toggleSound,
    darkMode,
    toggleDarkMode,
    settings,
  } = useApp();

  const forceLocalDemo = searchParams.get('demo') === '1';

  const [myUid, setMyUid] = useState<string | null>(null);
  const [phase, setPhase] = useState<MatchingPhase>('idle');
  const [secondsLeft, setSecondsLeft] = useState<number>(
    Math.max(30, settings.aiFallbackSeconds || 30)
  );
  const [matchId, setMatchId] = useState<string | null>(null);
  const [strangerUid, setStrangerUid] = useState<string | null>(null);
  const [matchRecord, setMatchRecord] = useState<MatchRecord | null>(null);
  const [aiPersona, setAiPersona] = useState<AiPersona | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [pendingMessages, setPendingMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [aiTyping, setAiTyping] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [browserOnline, setBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Menus & Modals
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);

  // Refs to prevent double-click races and stale closures
  const isTransitioningRef = useRef(false);
  const queueCleanupRef = useRef<(() => void) | null>(null);
  const matchUnsubRef = useRef<(() => void) | null>(null);
  const msgsUnsubRef = useRef<(() => void) | null>(null);
  const waitTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const aiSessionRef = useRef<AiStrangerSession | null>(null);
  const aiTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef(0);
  const activeMatchIdRef = useRef<string | null>(null);
  const myUidRef = useRef<string | null>(null);
  const matchingStageRef = useRef<
    'idle' | 'searching' | 'claiming_human' | 'matched_human' | 'timed_out_ai'
  >('idle');
  const recentSendTimestampsRef = useRef<number[]>([]);

  useEffect(() => {
    activeMatchIdRef.current = matchId;
  }, [matchId]);

  useEffect(() => {
    myUidRef.current = myUid;
  }, [myUid]);

  // Redirect to rules if not accepted
  useEffect(() => {
    if (!rulesAccepted) {
      navigate(forceLocalDemo ? '/rules?demo=1' : '/rules', { replace: true });
    }
  }, [rulesAccepted, navigate, forceLocalDemo]);

  // Monitor browser online/offline
  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 3500);
  }, []);

  const clearRoomListeners = useCallback(() => {
    if (queueCleanupRef.current) {
      queueCleanupRef.current();
      queueCleanupRef.current = null;
    }
    if (matchUnsubRef.current) {
      matchUnsubRef.current();
      matchUnsubRef.current = null;
    }
    if (msgsUnsubRef.current) {
      msgsUnsubRef.current();
      msgsUnsubRef.current = null;
    }
    if (waitTimerRef.current) {
      clearInterval(waitTimerRef.current);
      waitTimerRef.current = null;
    }
    aiTimersRef.current.forEach((t) => clearTimeout(t));
    aiTimersRef.current = [];
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
  }, []);

  const startAiDemoMode = useCallback(
    async (uid: string | null) => {
      clearRoomListeners();
      const aiId = `ai_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const session = new AiStrangerSession(undefined, 115_000);
      aiSessionRef.current = session;
      setAiPersona(session.persona);

      setMatchId(aiId);
      setStrangerUid('ai_demo');
      setMatchRecord({
        id: aiId,
        type: 'ai',
        status: 'active',
        participants: uid ? { [uid]: true } : {},
        createdAt: Date.now(),
      });
      setMessages([]);
      setPendingMessages([]);
      setPhase('ai_connected');
      playMatchConnectedSound(soundEnabled);

      if (uid && firebaseReady) {
        updatePresenceState(uid, 'chatting');
        registerAiSessionInDb(uid, aiId);
      }

      // Natural initial AI typing + greeting
      setAiTyping(true);
      const t1 = setTimeout(() => {
        setAiTyping(false);
        const greeting = session.getInitialGreeting();
        setMessages([
          {
            id: `ai_msg_${Date.now()}`,
            senderUid: 'ai_demo',
            text: greeting,
            timestamp: Date.now(),
            status: 'sent',
          },
        ]);
        playMessageSound(soundEnabled, false);
      }, 950);
      aiTimersRef.current.push(t1);

      // Natural auto-end after ~2 minutes if idle
      const tEnd = setTimeout(() => {
        setMatchRecord((prev) => {
          if (!prev || prev.status === 'ended') return prev;
          setMessages((curr) => [
            ...curr,
            {
              id: `ai_farewell_${Date.now()}`,
              senderUid: 'ai_demo',
              text: session.getFarewell(''),
              timestamp: Date.now(),
              status: 'sent',
            },
          ]);
          return {
            ...prev,
            status: 'ended',
            endedAt: Date.now(),
            endReason: 'ai_finished',
          };
        });
        setPhase('ended');
      }, 120_000);
      aiTimersRef.current.push(tEnd);
    },
    [clearRoomListeners, firebaseReady, soundEnabled]
  );

  const beginMatchingFlow = useCallback(async () => {
    if (isTransitioningRef.current) return;
    isTransitioningRef.current = true;
    setErrorMsg(null);
    setMenuOpen(false);
    clearRoomListeners();

    setMessages([]);
    setPendingMessages([]);
    setMatchId(null);
    setStrangerUid(null);
    setMatchRecord(null);
    setAiPersona(null);
    setAiTyping(false);
    prevMsgCountRef.current = 0;

    if (!firebaseReady || forceLocalDemo) {
      if (forceLocalDemo) {
        await startAiDemoMode(null);
      } else {
        setPhase('error');
        setErrorMsg('Firebase is not configured.');
      }
      isTransitioningRef.current = false;
      return;
    }

    try {
      setPhase('authenticating');
      const uid = await ensureAnonymousSession();
      setMyUid(uid);
      await updatePresenceState(uid, 'waiting', null);

      const fallbackSec = Math.max(30, settings.aiFallbackSeconds || 30);
      setSecondsLeft(fallbackSec);
      setPhase('looking');
      matchingStageRef.current = 'searching';

      waitTimerRef.current = setInterval(() => {
        setSecondsLeft((prev) => {
          if (matchingStageRef.current === 'claiming_human') {
            return Math.max(1, prev);
          }
          if (prev <= 1) {
            if (waitTimerRef.current) {
              clearInterval(waitTimerRef.current);
              waitTimerRef.current = null;
            }
            // Only enter AI fallback if still searching and NOT claiming/matched with a human
            if (matchingStageRef.current === 'searching') {
              matchingStageRef.current = 'timed_out_ai';
              leaveWaitingQueue(uid);
              if (queueCleanupRef.current) {
                queueCleanupRef.current();
                queueCleanupRef.current = null;
              }
              if (settings.aiDemoEnabled) {
                startAiDemoMode(uid);
              } else {
                setPhase('timeout');
              }
            }
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

      const cleanupQueue = await startHumanMatching(
        uid,
        (result) => {
          if (matchingStageRef.current === 'timed_out_ai') return;
          matchingStageRef.current = 'matched_human';
          if (waitTimerRef.current) {
            clearInterval(waitTimerRef.current);
            waitTimerRef.current = null;
          }
          setMatchId(result.matchId);
          setStrangerUid(result.strangerUid);
          setMatchRecord(result.match);
          setPhase('just_connected');
          updatePresenceState(uid, 'chatting', result.matchId);
          playMatchConnectedSound(soundEnabled);

          // Brief crisp "Connected" state before opening live message stream
          const tConnected = setTimeout(() => {
            setPhase((curr) => (curr === 'just_connected' ? 'connected' : curr));
          }, 900);
          aiTimersRef.current.push(tConnected);

          matchUnsubRef.current = subscribeMatch(
            result.matchId,
            (updatedMatch) => {
              if (!updatedMatch) return;
              setMatchRecord(updatedMatch);
              if (updatedMatch.status === 'ended') {
                setPhase('ended');
              }
            },
            (err) => {
              setErrorMsg(`Match connection error: ${err.message}`);
            }
          );

          msgsUnsubRef.current = subscribeMessages(
            result.matchId,
            (list) => {
              setMessages(list);
              setPendingMessages((prev) =>
                prev.filter(
                  (p) =>
                    !list.some(
                      (m) =>
                        m.senderUid === uid &&
                        m.text === p.text &&
                        Math.abs(m.timestamp - p.timestamp) < 10_000
                    )
                )
              );
              const latest = list[list.length - 1];
              if (latest && latest.senderUid !== uid) {
                updateLastRead(result.matchId, uid, Date.now());
              }
            },
            (err) => {
              setErrorMsg(`Permission or database error: ${err.message}`);
            }
          );
        },
        (statusPhase) => {
          if (statusPhase === 'connecting' && matchingStageRef.current === 'searching') {
            matchingStageRef.current = 'claiming_human';
          } else if (statusPhase === 'searching' && matchingStageRef.current === 'claiming_human') {
            matchingStageRef.current = 'searching';
          }
          if (matchingStageRef.current !== 'matched_human' && matchingStageRef.current !== 'timed_out_ai') {
            setPhase(statusPhase);
          }
        },
        (err) => {
          if (matchingStageRef.current === 'searching' || matchingStageRef.current === 'claiming_human') {
            matchingStageRef.current = 'idle';
            clearRoomListeners();
            setPhase('error');
            setErrorMsg(err.message || 'Unable to connect to matching queue.');
          }
        }
      );

      queueCleanupRef.current = cleanupQueue;
    } catch (err) {
      setPhase('error');
      setErrorMsg(
        err instanceof Error ? err.message : 'Authentication or database connection failed.'
      );
    } finally {
      isTransitioningRef.current = false;
    }
  }, [
    clearRoomListeners,
    firebaseReady,
    forceLocalDemo,
    settings.aiDemoEnabled,
    settings.aiFallbackSeconds,
    soundEnabled,
    startAiDemoMode,
  ]);

  // Start matching on mount once rules accepted
  useEffect(() => {
    if (!rulesAccepted) return;
    beginMatchingFlow();

    return () => {
      clearRoomListeners();
      const uid = myUidRef.current;
      const mid = activeMatchIdRef.current;
      if (uid) {
        leaveWaitingQueue(uid);
      }
      if (uid && mid && !mid.startsWith('ai_')) {
        endMatch(mid, uid, 'disconnected');
      } else if (uid) {
        updatePresenceState(uid, 'browsing', null);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rulesAccepted]);

  // Play sound on new incoming stranger message
  useEffect(() => {
    if (messages.length > prevMsgCountRef.current) {
      const last = messages[messages.length - 1];
      if (last && last.senderUid !== (myUid || 'local_user') && !last.isSystem) {
        playMessageSound(soundEnabled, false);
      }
    }
    prevMsgCountRef.current = messages.length;
  }, [messages, myUid, soundEnabled]);

  // Auto-scroll to bottom on new messages or typing
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, pendingMessages, aiTyping, phase]);

  const isSearching =
    phase === 'authenticating' ||
    phase === 'looking' ||
    phase === 'searching' ||
    phase === 'connecting';

  const isAiMode = matchRecord?.type === 'ai' || phase === 'ai_connected';
  const isChatEnded = phase === 'ended' || matchRecord?.status === 'ended';
  const isConnected = phase === 'connected' || phase === 'ai_connected';

  const handleCancelSearch = async () => {
    matchingStageRef.current = 'idle';
    clearRoomListeners();
    if (myUid && firebaseReady) {
      await leaveWaitingQueue(myUid);
      await updatePresenceState(myUid, 'browsing', null);
    }
    navigate('/');
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value.slice(0, MAX_MESSAGE_LENGTH);
    setInputText(val);

    if (!isAiMode && matchId && myUid && !isChatEnded) {
      setTypingState(matchId, myUid, val.trim().length > 0);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        if (matchId && myUid) setTypingState(matchId, myUid, false);
      }, 2200);
    }
  };

  const handleSendMessage = async (retryMsg?: ChatMessage) => {
    const raw = retryMsg ? retryMsg.text : inputText;
    const text = sanitizeMessageText(raw);
    if (!text || isChatEnded || !isConnected) return;

    if (!retryMsg) {
      const now = Date.now();
      const recent = recentSendTimestampsRef.current.filter((t) => now - t < 3000);
      const lastSent = recent[recent.length - 1] || 0;
      if (now - lastSent < 300 || recent.length >= 5) {
        showToast('Please slow down a little before sending more messages.');
        return;
      }
      recentSendTimestampsRef.current = [...recent, now];
      setInputText('');
      if (!isAiMode && matchId && myUid) {
        setTypingState(matchId, myUid, false);
      }
    }

    const senderId = myUid || 'local_user';

    if (isAiMode) {
      const userMsg: ChatMessage = {
        id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        senderUid: senderId,
        text,
        timestamp: Date.now(),
        status: 'sent',
      };
      setMessages((prev) => [...prev, userMsg]);
      playMessageSound(soundEnabled, true);

      const session = aiSessionRef.current;
      if (!session) return;

      setAiTyping(true);
      const delay = 800 + Math.min(1200, text.length * 16);
      const tReply = setTimeout(() => {
        setAiTyping(false);
        const reply = session.generateReply(text);
        setMessages((prev) => [
          ...prev,
          {
            id: `ai_${Date.now()}`,
            senderUid: 'ai_demo',
            text: reply.text,
            timestamp: Date.now(),
            status: 'sent',
          },
        ]);
        playMessageSound(soundEnabled, false);

        if (reply.shouldEndAfter) {
          if (matchId && myUid && firebaseReady) {
            endMatch(matchId, myUid, 'ai_finished');
          }
          setMatchRecord((prev) =>
            prev ? { ...prev, status: 'ended', endedAt: Date.now(), endReason: 'ai_finished' } : prev
          );
          setPhase('ended');
        }
      }, delay);
      aiTimersRef.current.push(tReply);
      return;
    }

    // Real Human Chat Send
    if (!matchId || !myUid) return;

    const tempId = retryMsg ? retryMsg.id : `pending_${Date.now()}`;
    const optimistic: ChatMessage = {
      id: tempId,
      senderUid: myUid,
      text,
      timestamp: Date.now(),
      status: 'sending',
    };

    setPendingMessages((prev) => [...prev.filter((m) => m.id !== tempId), optimistic]);

    try {
      await sendMessage(matchId, myUid, text);
      playMessageSound(soundEnabled, true);
      setPendingMessages((prev) => prev.filter((m) => m.id !== tempId));
    } catch {
      setPendingMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, status: 'failed' } : m))
      );
      showToast('Failed to send message. Tap retry.');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleNextStranger = async () => {
    if (isTransitioningRef.current) return;
    if (matchId && myUid && firebaseReady && !isChatEnded) {
      await endMatch(matchId, myUid, 'next');
    }
    await beginMatchingFlow();
  };

  const handleEndChat = async () => {
    setEndConfirmOpen(false);
    setMenuOpen(false);
    clearRoomListeners();
    if (myUid && firebaseReady) {
      await leaveWaitingQueue(myUid);
      if (matchId && !isChatEnded) {
        await endMatch(matchId, myUid, 'ended');
      }
      await updatePresenceState(myUid, 'browsing');
    }
    setMatchRecord((prev) =>
      prev ? { ...prev, status: 'ended', endedAt: Date.now(), endReason: 'ended' } : prev
    );
    setPhase('ended');
  };

  const handleBlockStranger = async () => {
    setBlockConfirmOpen(false);
    setMenuOpen(false);
    if (!myUid || !strangerUid || strangerUid === 'ai_demo' || !firebaseReady) return;
    try {
      await blockStranger(myUid, strangerUid);
      if (matchId && !isChatEnded) {
        await endMatch(matchId, myUid, 'blocked');
      }
      setPhase('ended');
      showToast('Stranger blocked. You will not be matched again.');
    } catch {
      showToast('Could not block stranger right now.');
    }
  };

  const handleSubmitReport = async (
    reason: ReportReason,
    details: string,
    alsoBlock: boolean
  ) => {
    if (!firebaseReady || !myUid || !matchId) {
      throw new Error('Firebase is required to save moderation reports.');
    }
    await submitReport({
      reporterUid: myUid,
      reportedUid: strangerUid || 'ai_demo',
      matchId,
      sessionType: isAiMode ? 'ai' : 'human',
      reason,
      details,
      messages,
    });
    if (alsoBlock && strangerUid && strangerUid !== 'ai_demo') {
      await blockStranger(myUid, strangerUid);
    }
    if (!isChatEnded) {
      await endMatch(matchId, myUid, 'reported');
      setPhase('ended');
    }
    showToast('Report submitted for safety review.');
  };

  const strangerIsTyping =
    isAiMode
      ? aiTyping
      : Boolean(strangerUid && matchRecord?.typing && matchRecord.typing[strangerUid] === true);

  const strangerLastRead =
    !isAiMode && strangerUid && matchRecord?.lastRead ? matchRecord.lastRead[strangerUid] || 0 : 0;

  const combinedMessages = [...messages, ...pendingMessages];
  const currentUid = myUid || 'local_user';
  const lastOwnMessageId = [...combinedMessages]
    .reverse()
    .find((m) => m.senderUid === currentUid && !m.isSystem)?.id;

  return (
    <div className="h-dvh flex flex-col bg-dotted-canvas overflow-hidden">
      {/* Compact Sticky Chat Header */}
      <header className="shrink-0 h-14 sm:h-16 border-b border-[var(--border-subtle)] bg-[var(--bg-card)]/95 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between gap-3 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#20B889] rounded-lg shrink-0 cursor-pointer"
            title="Return Home"
          >
            <BrandLogo compact />
          </button>
          <span className="hidden sm:inline text-[#4C6358] dark:text-[#91A59B]" aria-hidden="true">
            ·
          </span>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-semibold truncate">
              {isSearching
                ? 'Looking for a stranger...'
                : phase === 'just_connected'
                  ? 'Connected'
                  : isAiMode
                    ? `AI Demo Stranger${aiPersona ? ` (${aiPersona})` : ''}`
                    : isConnected
                      ? 'Chatting with a stranger'
                      : phase === 'ended'
                        ? 'Chat ended'
                        : 'Two Strangers BD'}
            </div>
            <div className="text-[11px] text-[#4C6358] dark:text-[#91A59B] font-mono-tabular truncate">
              {firebaseReady && !forceLocalDemo ? `${onlineCount} online` : 'Offline AI Demo'}
            </div>
          </div>
        </div>

        {/* Three-dot menu */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Chat options menu"
            aria-expanded={menuOpen}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-black/10 dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setMenuOpen(false)}
                aria-hidden="true"
              />
              <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] shadow-2xl py-2 z-50 text-sm">
                <button
                  type="button"
                  disabled={!isConnected && !isSearching}
                  onClick={() => {
                    setMenuOpen(false);
                    setEndConfirmOpen(true);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 flex items-center gap-3 hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-40 text-left cursor-pointer"
                >
                  <LogOut className="w-4 h-4 text-[#91A59B]" />
                  <span>End Chat</span>
                </button>

                <button
                  type="button"
                  disabled={!matchId || !firebaseReady}
                  onClick={() => {
                    setMenuOpen(false);
                    setReportOpen(true);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 flex items-center gap-3 hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-40 text-left text-[#FF5575] cursor-pointer"
                >
                  <Flag className="w-4 h-4" />
                  <span>Report Stranger</span>
                </button>

                <button
                  type="button"
                  disabled={!strangerUid || strangerUid === 'ai_demo' || !firebaseReady}
                  onClick={() => {
                    setMenuOpen(false);
                    setBlockConfirmOpen(true);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 flex items-center gap-3 hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-40 text-left text-[#FF5575] cursor-pointer"
                >
                  <Ban className="w-4 h-4" />
                  <span>Block Stranger</span>
                </button>

                <div className="my-1.5 border-t border-[var(--border-subtle)]" />

                <button
                  type="button"
                  onClick={() => {
                    toggleSound();
                    setMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/5 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    {soundEnabled ? (
                      <Volume2 className="w-4 h-4 text-[#20B889]" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-[#91A59B]" />
                    )}
                    <span>Sound</span>
                  </span>
                  <span className="text-xs font-mono-tabular text-[#91A59B]">
                    {soundEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    toggleDarkMode();
                    setMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/5 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    {darkMode ? (
                      <Moon className="w-4 h-4 text-[#20B889]" />
                    ) : (
                      <Sun className="w-4 h-4 text-[#20B889]" />
                    )}
                    <span>Dark Mode</span>
                  </span>
                  <span className="text-xs font-mono-tabular text-[#91A59B]">
                    {darkMode ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      {/* Network Disconnected / Reconnect Banner */}
      {((!browserOnline && !isAiMode && !forceLocalDemo) ||
        (firebaseReady &&
          !rtdbConnected &&
          !isAiMode &&
          !forceLocalDemo &&
          phase !== 'authenticating' &&
          phase !== 'error' &&
          !authError)) && (
        <div className="shrink-0 bg-[#FF5575]/15 border-b border-[#FF5575]/30 px-4 py-2 text-xs text-[#FF5575] flex items-center justify-center gap-2">
          <WifiOff className="w-3.5 h-3.5" />
          <span>
            {!browserOnline
              ? 'Internet disconnected. Waiting to reconnect...'
              : 'Reconnecting to Firebase server...'}
          </span>
        </div>
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-xl bg-[var(--bg-card)] border border-[#20B889]/40 text-xs font-medium shadow-lg">
          {toastMsg}
        </div>
      )}

      {/* Main Message / Matching Viewport */}
      <main className="flex-1 overflow-y-auto px-3 sm:px-6 py-4">
        <div className="max-w-3xl mx-auto h-full flex flex-col">
          {/* Firebase Not Configured Setup View */}
          {!firebaseReady && !forceLocalDemo && (
            <div className="my-auto py-6">
              <FirebaseSetupCard onStartOfflineAiDemo={() => startAiDemoMode(null)} />
            </div>
          )}

          {/* Searching Screen with Overlapping Green & Pink Circles Animation */}
          {isSearching && (
            <div className="my-auto mx-auto max-w-md w-full rounded-3xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-8 sm:p-10 text-center space-y-6">
              {/* Two Overlapping Animated Circles (Emerald Green + Brand Pink) */}
              <div
                className="relative h-20 flex items-center justify-center"
                aria-hidden="true"
              >
                <div className="w-12 h-12 rounded-full bg-[#20B889] mix-blend-screen animate-circle-green" />
                <div className="w-12 h-12 rounded-full bg-[#FF5575] mix-blend-screen animate-circle-pink" />
              </div>

              <div className="space-y-2">
                <h1 className="text-xl font-semibold">
                  {phase === 'connecting'
                    ? 'Connecting...'
                    : 'Looking for someone to chat with...'}
                </h1>
                <p className="text-sm text-[#4C6358] dark:text-[#91A59B] font-bangla">
                  {phase === 'authenticating'
                    ? 'নিরাপদ সেশন তৈরি হচ্ছে...'
                    : `রিয়েল ব্যবহারকারী খোঁজা হচ্ছে (${secondsLeft}s)`}
                </p>
              </div>

              <div className="flex items-center justify-center pt-1">
                <button
                  type="button"
                  onClick={handleCancelSearch}
                  className="min-h-[44px] px-6 py-2.5 rounded-xl border border-[var(--border-subtle)] hover:border-[#FF5575]/60 hover:text-[#FF5575] text-sm font-medium transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Brief "Connected" Screen */}
          {phase === 'just_connected' && (
            <div className="my-auto mx-auto max-w-sm w-full rounded-3xl bg-[var(--bg-card)] border border-[#20B889]/40 p-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-[#20B889]/15 text-[#20B889] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h1 className="text-2xl font-bold text-[#20B889]">Connected</h1>
                <p className="text-sm text-[#4C6358] dark:text-[#91A59B]">
                  Opening your 1-on-1 chat room...
                </p>
              </div>
            </div>
          )}

          {/* Timeout / Error State */}
          {(phase === 'timeout' || (phase === 'error' && firebaseReady)) && (
            <div className="my-auto mx-auto max-w-md w-full rounded-3xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-8 text-center space-y-5">
              <h1 className="text-xl font-semibold text-[#FF5575]">
                {phase === 'timeout' ? 'No stranger found right now' : 'Connection issue'}
              </h1>
              <p className="text-sm text-[#4C6358] dark:text-[#91A59B]">
                {errorMsg ||
                  'Everyone in the queue may already be paired. Try searching again in a moment.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={beginMatchingFlow}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#20B889] text-[#06130F] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Try Again</span>
                </button>
                <button
                  type="button"
                  onClick={() => startAiDemoMode(myUid)}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[var(--border-subtle)] text-sm font-medium cursor-pointer"
                >
                  Open AI Demo
                </button>
              </div>
            </div>
          )}

          {/* Connected / Ended Conversation Stream */}
          {(isConnected || phase === 'ended') && (
            <div className="flex-1 flex flex-col space-y-3 pb-2">
              {/* Session Disclosure Banner */}
              {isAiMode ? (
                <div className="rounded-2xl bg-[#20B889]/10 border border-[#20B889]/30 px-4 py-3 text-xs sm:text-sm flex items-start gap-3">
                  <Bot className="w-4 h-4 text-[#20B889] mt-0.5 shrink-0" />
                  <div className="space-y-0.5">
                    <div className="font-semibold text-[#20B889]">
                      AI Demo · Simulated Conversation
                    </div>
                    <p className="text-[#4C6358] dark:text-[#91A59B] font-bangla text-xs">
                      আপনি এখন AI Demo মোডের সাথে কথা বলছেন (বাস্তব মানুষ নয়)। যেকোনো সময় Next চাপলে
                      নতুন ম্যাচ খোঁজা হবে।
                    </p>
                  </div>
                </div>
              ) : (
                <div className="text-center py-2 text-xs text-[#20B889] font-medium">
                  Connected · Say hi in Bangla or English!
                </div>
              )}

              {/* Messages */}
              {combinedMessages.map((msg) => {
                const isMine = msg.senderUid === currentUid;
                const isLatestMine = isMine && msg.id === lastOwnMessageId;
                const isSeen =
                  isLatestMine && msg.status === 'sent' && strangerLastRead >= msg.timestamp;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[82%] sm:max-w-[72%] rounded-2xl px-4 py-2.5 text-sm sm:text-[15px] leading-relaxed whitespace-pre-wrap break-words ${
                        isMine
                          ? 'bg-[#20B889] text-[#06130F] rounded-tr-sm font-medium'
                          : 'bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[#0A1B15] dark:text-[#F2F7F4] rounded-tl-sm'
                      }`}
                    >
                      <p className="font-bangla">{msg.text}</p>
                    </div>

                    <div className="mt-1 px-1 flex items-center gap-2 text-[11px] text-[#4C6358] dark:text-[#91A59B] font-mono-tabular">
                      <span>{formatTime(msg.timestamp)}</span>
                      {isMine && msg.status === 'sending' && <span>Sending...</span>}
                      {isMine && msg.status === 'failed' && (
                        <button
                          type="button"
                          onClick={() => handleSendMessage(msg)}
                          className="text-[#FF5575] underline cursor-pointer"
                        >
                          Failed · Retry
                        </button>
                      )}
                      {isSeen && <span className="text-[#20B889]">Seen</span>}
                    </div>
                  </div>
                );
              })}

              {/* Stranger Typing Indicator */}
              {strangerIsTyping && !isChatEnded && (
                <div className="flex items-start">
                  <div className="rounded-2xl rounded-tl-sm bg-[var(--bg-card)] border border-[var(--border-subtle)] px-4 py-3 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#20B889] typing-dot-1" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#20B889] typing-dot-2" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#20B889] typing-dot-3" />
                    <span className="text-xs text-[#4C6358] dark:text-[#91A59B] ml-1.5">
                      {isAiMode ? 'AI Stranger is typing...' : 'Stranger is typing...'}
                    </span>
                  </div>
                </div>
              )}

              {/* Chat Ended Banner inside Stream */}
              {isChatEnded && (
                <div className="pt-4 pb-2">
                  <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 text-center space-y-3">
                    <p className="text-sm font-medium">
                      {matchRecord?.endReason === 'disconnected' ||
                      (matchRecord?.endedBy && matchRecord.endedBy !== myUid)
                        ? 'Stranger has disconnected.'
                        : matchRecord?.endReason === 'ai_finished'
                          ? 'AI Demo session finished.'
                          : 'You ended this chat.'}
                    </p>
                    <p className="text-xs text-[#4C6358] dark:text-[#91A59B]">
                      This session is closed and cannot receive new messages.
                    </p>
                    <div className="flex items-center justify-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={handleNextStranger}
                        className="min-h-[44px] px-5 py-2 rounded-xl bg-[#20B889] text-[#06130F] font-semibold text-sm inline-flex items-center gap-2 cursor-pointer"
                      >
                        <SkipForward className="w-4 h-4" />
                        <span>Find New Stranger</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/')}
                        className="min-h-[44px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-sm font-medium cursor-pointer"
                      >
                        Home
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>
      </main>

      {/* Bottom Input Bar */}
      {(isConnected || phase === 'ended') && (
        <footer className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-card)]/95 backdrop-blur-md px-3 sm:px-6 py-2.5">
          <div className="max-w-3xl mx-auto flex items-end gap-2 sm:gap-3">
            <button
              type="button"
              onClick={handleNextStranger}
              title="Skip and find a new stranger"
              className="min-h-[46px] px-3.5 sm:px-4 rounded-xl border border-[var(--border-subtle)] hover:border-[#FF5575]/60 hover:text-[#FF5575] font-semibold text-xs sm:text-sm inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
              <span>Next</span>
            </button>

            <div className="flex-1 relative">
              <textarea
                rows={1}
                value={inputText}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                disabled={isChatEnded}
                maxLength={MAX_MESSAGE_LENGTH}
                placeholder={
                  isChatEnded ? 'Chat ended. Tap Next...' : 'Type in Bangla or English...'
                }
                className="w-full min-h-[46px] max-h-28 resize-none rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] focus:border-[#20B889] focus:outline-none px-3.5 py-2.5 text-sm sm:text-[15px] font-bangla disabled:opacity-50"
              />
              {inputText.length >= 800 && (
                <span className="absolute right-2.5 bottom-1.5 text-[10px] font-mono-tabular text-[#91A59B]">
                  {inputText.length}/{MAX_MESSAGE_LENGTH}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleSendMessage()}
              disabled={isChatEnded || !sanitizeMessageText(inputText)}
              aria-label="Send message"
              className="min-h-[46px] min-w-[46px] sm:px-5 rounded-xl bg-[#20B889] hover:bg-[#199e75] disabled:opacity-40 text-[#06130F] font-semibold text-sm inline-flex items-center justify-center gap-2 shrink-0 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </div>
        </footer>
      )}

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        onSubmit={handleSubmitReport}
        isAiSession={isAiMode}
      />

      <ConfirmModal
        open={blockConfirmOpen}
        title="Block Stranger?"
        description="This will immediately end the current chat and prevent this user from matching with you again."
        confirmLabel="Block & End Chat"
        danger
        onConfirm={handleBlockStranger}
        onCancel={() => setBlockConfirmOpen(false)}
      />

      <ConfirmModal
        open={endConfirmOpen}
        title="End this chat?"
        description="Your current conversation will be closed for both participants."
        confirmLabel="End Chat"
        danger
        onConfirm={handleEndChat}
        onCancel={() => setEndConfirmOpen(false)}
      />
    </div>
  );
}
