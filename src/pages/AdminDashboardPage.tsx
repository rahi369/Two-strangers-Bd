import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Bot,
  Eye,
  LogOut,
  MessageSquare,
  Settings,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useApp } from '../context/AppContext';
import {
  checkIsAdmin,
  fetchChatTranscriptForAdmin,
  forceEndMatchByAdmin,
  logoutAdmin,
  saveAdminSettings,
  subscribeAdminData,
  updateReportStatus,
  type AdminSnapshotData,
} from '../services/adminService';
import { formatDateTime, maskUid } from '../utils/formatters';
import type { AppSettings, ChatMessage, ReportRecord } from '../types/chat';

type AdminTab = 'overview' | 'chats' | 'reports' | 'sessions' | 'logs' | 'settings';

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const { firebaseReady, uid, isAnonymous } = useApp();

  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [data, setData] = useState<AdminSnapshotData | null>(null);
  const [permError, setPermError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');

  // Transcript viewer
  const [inspectMatchId, setInspectMatchId] = useState<string | null>(null);
  const [inspectMessages, setInspectMessages] = useState<ChatMessage[]>([]);
  const [inspectLoading, setInspectLoading] = useState(false);

  // Report detail viewer
  const [selectedReport, setSelectedReport] = useState<ReportRecord | null>(null);

  // Settings form
  const [draftSettings, setDraftSettings] = useState<AppSettings | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseReady) {
      navigate('/admin/login', { replace: true });
      return;
    }
    if (uid === null) {
      // Wait briefly for auth state initialization
      const timer = setTimeout(() => {
        navigate('/admin/login', { replace: true });
      }, 1200);
      return () => clearTimeout(timer);
    }
    if (isAnonymous) {
      navigate('/admin/login', { replace: true });
      return;
    }

    let unsub: (() => void) | null = null;
    checkIsAdmin(uid).then((ok) => {
      if (!ok) {
        setAuthorized(false);
        navigate('/admin/login', { replace: true });
        return;
      }
      setAuthorized(true);
      unsub = subscribeAdminData(
        (snapshot) => {
          setData(snapshot);
          setDraftSettings((prev) => prev || snapshot.settings);
        },
        (msg) => setPermError(msg)
      );
    });

    return () => {
      if (unsub) unsub();
    };
  }, [firebaseReady, uid, isAnonymous, navigate]);

  const handleInspectChat = async (matchId: string) => {
    setInspectMatchId(matchId);
    setInspectLoading(true);
    try {
      const msgs = await fetchChatTranscriptForAdmin(matchId);
      setInspectMessages(msgs);
    } catch {
      setInspectMessages([]);
    } finally {
      setInspectLoading(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftSettings) return;
    setSavingSettings(true);
    setSettingsSavedMsg(null);
    try {
      const normalizedSettings = {
        ...draftSettings,
        aiFallbackSeconds: Math.max(30, Number(draftSettings.aiFallbackSeconds) || 30),
      };
      setDraftSettings(normalizedSettings);
      await saveAdminSettings(normalizedSettings);
      setSettingsSavedMsg('Settings saved to Realtime Database.');
    } catch (err) {
      setSettingsSavedMsg(
        err instanceof Error ? err.message : 'Failed to save settings.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleLogout = async () => {
    await logoutAdmin();
    navigate('/admin/login', { replace: true });
  };

  if (authorized === null) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-dotted-canvas p-6">
        <div className="text-sm text-[#91A59B]">Verifying administrator authorization...</div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-dotted-canvas p-6 gap-4 text-center">
        <div className="text-sm text-[#FF5575]">
          {permError ? `Database access error: ${permError}` : 'Loading Admin Dashboard...'}
        </div>
        {permError && (
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[44px] px-5 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-medium cursor-pointer"
          >
            Sign Out
          </button>
        )}
      </div>
    );
  }

  const allMatches = [
    ...data.activeHumanChats,
    ...data.activeAiChats,
    ...data.recentEndedChats,
  ];

  return (
    <div className="min-h-dvh flex flex-col bg-dotted-canvas">
      {/* Admin Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-card)]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/" className="shrink-0">
              <BrandLogo compact />
            </Link>
            <span className="text-[#91A59B]" aria-hidden="true">
              /
            </span>
            <span className="text-sm font-semibold truncate">Admin Console</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-[var(--border-subtle)] hover:border-[#FF5575]/60 text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-[#FF5575]" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 flex-1 space-y-6">
        {permError && (
          <div className="rounded-xl bg-[#FF5575]/10 border border-[#FF5575]/30 p-4 text-xs text-[#FF5575]">
            Database rule error: {permError}
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {(
            [
              { id: 'overview', label: 'Overview', icon: Activity },
              { id: 'chats', label: `Chats (${data.activeHumanChats.length + data.activeAiChats.length})`, icon: MessageSquare },
              { id: 'reports', label: `Reports (${data.reports.length})`, icon: AlertTriangle },
              { id: 'sessions', label: `Sessions (${data.userSessions.length})`, icon: Users },
              { id: 'logs', label: 'Security Logs', icon: Shield },
              { id: 'settings', label: 'Settings', icon: Settings },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-[#20B889] text-[#06130F] font-semibold'
                    : 'bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[#91A59B] hover:text-[#F2F7F4]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {[
                { label: 'Total Visitors', value: data.totalVisitors },
                { label: 'Current Online Users', value: data.onlineUsers, accent: 'text-[#20B889]' },
                { label: 'Active Human Chats', value: data.activeHumanChats.length, accent: 'text-[#20B889]' },
                { label: 'Active AI Chats', value: data.activeAiChats.length },
                { label: 'Waiting Users', value: data.waitingUsers },
                { label: 'Total Reports', value: data.reports.length, accent: data.reports.length > 0 ? 'text-[#FF5575]' : '' },
                { label: 'Blocked Users', value: data.blockedPairsCount },
                { label: 'Feedback Entries', value: data.feedbackList.length },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-1.5"
                >
                  <div className="text-xs text-[#4C6358] dark:text-[#91A59B]">{stat.label}</div>
                  <div className={`text-2xl sm:text-3xl font-bold font-mono-tabular ${stat.accent || ''}`}>
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 text-xs text-[#4C6358] dark:text-[#91A59B] leading-relaxed">
              <strong className="text-[#0A1B15] dark:text-[#F2F7F4]">
                Spark Plan Security Note:
              </strong>{' '}
              Admin reads are verified via Firebase Realtime Database Security Rules (
              <code className="font-mono-tabular">/admins/&#123;uid&#125;</code>). Because this
              MVP runs without server-side Cloud Functions, automated rate limiting and scheduled
              retention cleanup require manual Admin action or upgrading to Blaze Cloud Functions
              later.
            </div>
          </div>
        )}

        {/* CHATS MONITORING TAB */}
        {activeTab === 'chats' && (
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Chat Monitoring (Active & Recent)</h2>
              <span className="text-xs text-[#91A59B]">
                Human & AI sessions tracked separately
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] text-[#91A59B]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Match ID</th>
                    <th className="py-3 px-4 font-medium">Type</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium">Created</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {allMatches.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-[#91A59B]">
                        No active or recent chat sessions yet.
                      </td>
                    </tr>
                  ) : (
                    allMatches.map((m) => (
                      <tr key={m.id} className="hover:bg-white/[0.02]">
                        <td className="py-3 px-4 font-mono-tabular">{m.id}</td>
                        <td className="py-3 px-4">
                          {m.type === 'ai' ? (
                            <span className="inline-flex items-center gap-1 text-[#91A59B]">
                              <Bot className="w-3.5 h-3.5" /> AI Demo
                            </span>
                          ) : (
                            <span className="text-[#20B889] font-medium">Human 1:1</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={
                              m.status === 'active' ? 'text-[#20B889] font-medium' : 'text-[#91A59B]'
                            }
                          >
                            {m.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-[#91A59B]">
                          {formatDateTime(m.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleInspectChat(m.id)}
                            className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] hover:border-[#20B889] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Inspect</span>
                          </button>
                          {m.status === 'active' && uid && (
                            <button
                              type="button"
                              onClick={() => forceEndMatchByAdmin(m.id, uid)}
                              className="px-3 py-1.5 rounded-lg border border-[#FF5575]/40 text-[#FF5575] hover:bg-[#FF5575]/10 cursor-pointer"
                            >
                              Force End
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* REPORTS TAB */}
        {activeTab === 'reports' && (
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)]">
              <h2 className="text-base font-semibold">Moderation Reports</h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] text-[#91A59B]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Time</th>
                    <th className="py-3 px-4 font-medium">Reason</th>
                    <th className="py-3 px-4 font-medium">Session Type</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {data.reports.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-[#91A59B]">
                        No reports submitted yet.
                      </td>
                    </tr>
                  ) : (
                    data.reports.map((rep) => (
                      <tr key={rep.id} className="hover:bg-white/[0.02]">
                        <td className="py-3 px-4 font-mono-tabular text-[#91A59B]">
                          {formatDateTime(rep.createdAt)}
                        </td>
                        <td className="py-3 px-4 font-medium text-[#FF5575]">{rep.reason}</td>
                        <td className="py-3 px-4">{rep.sessionType}</td>
                        <td className="py-3 px-4 font-mono-tabular">{rep.status}</td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setSelectedReport(rep)}
                            className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] hover:border-[#20B889] cursor-pointer"
                          >
                            View Evidence
                          </button>
                          {rep.status !== 'resolved' && (
                            <button
                              type="button"
                              onClick={() => updateReportStatus(rep.id, 'resolved')}
                              className="px-3 py-1.5 rounded-lg bg-[#20B889]/15 text-[#20B889] cursor-pointer"
                            >
                              Mark Resolved
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* USER SESSIONS TAB */}
        {activeTab === 'sessions' && (
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)]">
              <h2 className="text-base font-semibold">Recent Anonymous User Sessions</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] text-[#91A59B]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Internal UID</th>
                    <th className="py-3 px-4 font-medium">Session Type</th>
                    <th className="py-3 px-4 font-medium">Active Match</th>
                    <th className="py-3 px-4 font-medium">Last Active</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {data.userSessions.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-[#91A59B]">
                        No user sessions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    data.userSessions.map((u) => (
                      <tr key={u.uid}>
                        <td className="py-3 px-4 font-mono-tabular">{maskUid(u.uid)}</td>
                        <td className="py-3 px-4">{u.sessionType}</td>
                        <td className="py-3 px-4 font-mono-tabular text-[#91A59B]">
                          {u.activeMatchId || '—'}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-[#91A59B]">
                          {formatDateTime(u.lastActiveAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SECURITY LOGS TAB */}
        {activeTab === 'logs' && (
          <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)]">
              <h2 className="text-base font-semibold">Security & Audit Logs</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] text-[#91A59B]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Timestamp</th>
                    <th className="py-3 px-4 font-medium">Event</th>
                    <th className="py-3 px-4 font-medium">UID</th>
                    <th className="py-3 px-4 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {data.securityLogs.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-[#91A59B]">
                        No security logs yet.
                      </td>
                    </tr>
                  ) : (
                    data.securityLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-3 px-4 font-mono-tabular text-[#91A59B] whitespace-nowrap">
                          {formatDateTime(log.timestamp)}
                        </td>
                        <td className="py-3 px-4 font-mono-tabular text-[#20B889]">{log.event}</td>
                        <td className="py-3 px-4 font-mono-tabular">{maskUid(log.uid)}</td>
                        <td className="py-3 px-4">{log.details}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* SETTINGS TAB */}
        {activeTab === 'settings' && draftSettings && (
          <form
            onSubmit={handleSaveSettings}
            className="max-w-xl rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 space-y-5"
          >
            <h2 className="text-base font-semibold">Platform Settings</h2>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#91A59B]">
                Human Wait Timeout Before AI Fallback (seconds)
              </label>
              <input
                type="number"
                min={30}
                max={120}
                value={draftSettings.aiFallbackSeconds}
                onChange={(e) =>
                  setDraftSettings({
                    ...draftSettings,
                    aiFallbackSeconds: Number(e.target.value) || 30,
                  })
                }
                className="w-full min-h-[44px] rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3.5 text-sm font-mono-tabular"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#91A59B]">
                Moderation Transcript Retention (days)
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={draftSettings.retentionDays}
                onChange={(e) =>
                  setDraftSettings({
                    ...draftSettings,
                    retentionDays: Number(e.target.value) || 7,
                  })
                }
                className="w-full min-h-[44px] rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3.5 text-sm font-mono-tabular"
              />
            </div>

            <label className="flex items-center gap-3 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={draftSettings.aiDemoEnabled}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, aiDemoEnabled: e.target.checked })
                }
                className="w-4 h-4 accent-[#20B889]"
              />
              <span>Enable AI Demo Stranger Fallback after queue timeout</span>
            </label>

            <label className="flex items-center gap-3 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={draftSettings.maintenanceMode}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, maintenanceMode: e.target.checked })
                }
                className="w-4 h-4 accent-[#FF5575]"
              />
              <span>Show Maintenance Notice Banner on Homepage</span>
            </label>

            {settingsSavedMsg && (
              <p className="text-xs text-[#20B889]">{settingsSavedMsg}</p>
            )}

            <button
              type="submit"
              disabled={savingSettings}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#20B889] text-[#06130F] font-semibold text-sm cursor-pointer"
            >
              {savingSettings ? 'Saving...' : 'Save Settings'}
            </button>
          </form>
        )}
      </div>

      {/* Chat Transcript Modal */}
      {inspectMatchId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-4 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold">Chat Transcript</h3>
                <p className="text-xs font-mono-tabular text-[#91A59B]">{inspectMatchId}</p>
              </div>
              <button
                type="button"
                onClick={() => setInspectMatchId(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-white/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 text-xs">
              {inspectLoading ? (
                <p className="text-[#91A59B]">Loading messages...</p>
              ) : inspectMessages.length === 0 ? (
                <p className="text-[#91A59B]">No messages stored in this room.</p>
              ) : (
                inspectMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px] text-[#91A59B] font-mono-tabular">
                      <span>{maskUid(msg.senderUid)}</span>
                      <span>{formatDateTime(msg.timestamp)}</span>
                    </div>
                    <p className="text-sm font-bangla">{msg.text}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Report Evidence Modal */}
      {selectedReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 space-y-4 max-h-[82vh] flex flex-col">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#FF5575]">
                  Report: {selectedReport.reason}
                </h3>
                <p className="text-xs font-mono-tabular text-[#91A59B]">
                  Match: {selectedReport.matchId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-white/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedReport.details && (
              <p className="text-xs bg-[var(--bg-canvas)] rounded-xl p-3 border border-[var(--border-subtle)]">
                Note: {selectedReport.details}
              </p>
            )}

            <div className="flex-1 overflow-y-auto space-y-2 pr-1 text-xs">
              {selectedReport.transcript && selectedReport.transcript.length > 0 ? (
                selectedReport.transcript.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#91A59B]">
                      <span
                        className={
                          item.sender === 'stranger' ? 'text-[#FF5575]' : 'text-[#20B889]'
                        }
                      >
                        {item.sender.toUpperCase()}
                      </span>
                      <span>{formatDateTime(item.timestamp)}</span>
                    </div>
                    <p className="text-sm font-bangla">{item.text}</p>
                  </div>
                ))
              ) : (
                <p className="text-[#91A59B]">No messages were captured in this report.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
