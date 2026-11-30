import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Switch,
  ScrollView,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { theme, useTheme } from '../theme';
import { config, setRuntimeApiUrl } from '../config';
import { localStore } from '../storage/localStore';
import { workspaceAuthService } from '../api/domainServices';

interface SettingsScreenProps {
  onBack: () => void;
  activeWorkspace: string;
  onSelectWorkspace: (ws: string, tenantId?: string) => void;
  onShowToast: (msg: string) => void;
  onLogout?: () => void;
  userName?: string;
  userEmail?: string;
  biometricEnabled?: boolean;
  onToggleBiometric?: (next: boolean) => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  onBack,
  activeWorkspace,
  onSelectWorkspace,
  onShowToast,
  onLogout,
  userName = 'User',
  userEmail = '',
  biometricEnabled: propBiometricEnabled = true,
  onToggleBiometric,
}) => {
  const { isDark } = useTheme();
  const cardBg = isDark ? '#111827' : '#FFFFFF';
  const borderColor = isDark ? '#1E293B' : '#E2E8F0';
  const canvasBg = isDark ? '#0B0F19' : '#F8FAFC';
  const textPrimary = isDark ? '#F8FAFC' : '#0F172A';
  const textSecondary = isDark ? '#94A3B8' : '#64748B';

  const [biometricsEnabled, setBiometricsEnabled] = useState(propBiometricEnabled);
  const [offlineSync, setOfflineSync] = useState(true);
  const [pushAlerts, setPushAlerts] = useState(true);

  // Server endpoint & diagnostic state
  const [serverUrl, setServerUrl] = useState<string>(config.apiUrl);
  const [pingStatus, setPingStatus] = useState<'IDLE' | 'TESTING' | 'SUCCESS' | 'FAILED'>('IDLE');
  const [pingMessage, setPingMessage] = useState<string>('');
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [workspaces, setWorkspaces] = useState<Array<{ tenant_id: string; tenant_name: string; role: string }>>([]);
  const [sessions, setSessions] = useState<any[]>([]);

  useEffect(() => {
    setBiometricsEnabled(propBiometricEnabled);
  }, [propBiometricEnabled]);

  useEffect(() => {
    let isMounted = true;
    localStore.getCustomServerUrl().then((saved) => {
      if (isMounted && saved) {
        setServerUrl(saved);
        setRuntimeApiUrl(saved);
      }
    });
    Promise.all([
      workspaceAuthService.fetchWorkspaces().catch(() => []),
      workspaceAuthService.fetchSessions().catch(() => []),
      workspaceAuthService.fetchAuditLogs().catch(() => []),
    ]).then(([wsList, sessList, logList]) => {
      if (!isMounted) return;
      if (wsList.length > 0) setWorkspaces(wsList);
      if (sessList.length > 0) setSessions(sessList);
      if (logList.length > 0) setAuditLogs(logList);
    });
    return () => { isMounted = false; };
  }, []);

  const handleTestConnection = async (targetUrl = serverUrl) => {
    const cleanUrl = targetUrl.trim().replace(/\/$/, '');
    setPingStatus('TESTING');
    setPingMessage('Connecting to ' + cleanUrl + '...');
    const startTime = Date.now();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(`${cleanUrl}/api/v1/health`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      const latency = Date.now() - startTime;
      if (res.ok || res.status === 503) {
        setPingStatus('SUCCESS');
        setPingMessage(`Online (${latency}ms)`);
        onShowToast(`Backend reachable: ${latency}ms latency`);
      } else {
        setPingStatus('FAILED');
        setPingMessage(`Server returned HTTP ${res.status}`);
        onShowToast(`Server error: HTTP ${res.status}`);
      }
    } catch (err: any) {
      setPingStatus('FAILED');
      setPingMessage('Unreachable (Offline or timeout)');
      onShowToast('Could not reach backend at ' + cleanUrl);
    }
  };

  const handleSaveServerUrl = async (urlToSave = serverUrl) => {
    const clean = urlToSave.trim().replace(/\/$/, '');
    setServerUrl(clean);
    setRuntimeApiUrl(clean);
    await localStore.setCustomServerUrl(clean);
    onShowToast(`Server configured: ${clean}`);
  };

  const handleToggleBiometrics = (val: boolean) => {
    setBiometricsEnabled(val);
    if (onToggleBiometric) {
      onToggleBiometric(val);
    } else {
      onShowToast(
        val
          ? 'Hardware KeyStore Biometric Guard Enabled'
          : 'Biometric Guard Disabled (Passcode Required)'
      );
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    const ok = await workspaceAuthService.revokeSession(sessionId);
    if (ok) {
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      onShowToast('Session revoked cleanly.');
    } else {
      onShowToast('Unable to revoke session right now.');
    }
  };

  const displayInitials = userName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || 'U';

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: canvasBg }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.backButton} onPress={onBack} activeOpacity={0.7}>
          <Text style={[styles.backArrow, { color: isDark ? '#60A5FA' : '#2563EB' }]}>‹</Text>
          <Text style={[styles.backLabel, { color: isDark ? '#60A5FA' : '#2563EB' }]}>Overview</Text>
        </TouchableOpacity>
        <Text style={[styles.screenTitle, { color: textPrimary }]}>Settings & Security</Text>
        <View style={styles.topRightBadge}>
          <Text style={styles.topRightBadgeText}>ENCRYPTED</Text>
        </View>
      </View>

      {/* Hardware Security Enclave Card */}
      <View style={[styles.heroCard, { backgroundColor: cardBg, borderColor }]}>
        <View style={styles.heroTopRow}>
          <View style={styles.lockIconBox}>
            <Text style={styles.lockIcon}>🛡️</Text>
          </View>
          <View style={styles.heroTextCol}>
            <Text style={[styles.heroTitle, { color: textPrimary }]}>Hardware SecureStore Enclave</Text>
            <Text style={[styles.heroSub, { color: textSecondary }]}>
              Android KeyStore / iOS Secure Enclave hardware custody
            </Text>
          </View>
        </View>

        <View style={styles.switchRow}>
          <View style={styles.switchTextCol}>
            <Text style={[styles.switchTitle, { color: textPrimary }]}>Biometric Authentication</Text>
            <Text style={[styles.switchSub, { color: textSecondary }]}>
              Require Fingerprint or Face Unlock to access ledger
            </Text>
          </View>
          <Switch
            value={biometricsEnabled}
            onValueChange={handleToggleBiometrics}
            trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
            thumbColor={theme.colors.surface}
          />
        </View>

        <View style={[styles.divider, { backgroundColor: borderColor }]} />

        <View style={styles.switchRow}>
          <View style={styles.switchTextCol}>
            <Text style={[styles.switchTitle, { color: textPrimary }]}>Deterministic Offline Ingestion</Text>
            <Text style={[styles.switchSub, { color: textSecondary }]}>
              Queue mutations securely when network drops
            </Text>
          </View>
          <Switch
            value={offlineSync}
            onValueChange={setOfflineSync}
            trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
            thumbColor={theme.colors.surface}
          />
        </View>

        <View style={[styles.divider, { backgroundColor: borderColor }]} />

        <View style={styles.switchRow}>
          <View style={styles.switchTextCol}>
            <Text style={[styles.switchTitle, { color: textPrimary }]}>Discrepancy Push Alerts</Text>
            <Text style={[styles.switchSub, { color: textSecondary }]}>
              Immediate alert on bank feed variance {'>'} ₹100
            </Text>
          </View>
          <Switch
            value={pushAlerts}
            onValueChange={setPushAlerts}
            trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
            thumbColor={theme.colors.surface}
          />
        </View>
      </View>

      {/* Cloud & Local Server Connection Card */}
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionHeading}>CLOUD & LOCAL SERVER CONNECTION</Text>
        <View style={[
          styles.statusBadge,
          pingStatus === 'SUCCESS' && { backgroundColor: '#E8F5EE' },
          pingStatus === 'FAILED' && { backgroundColor: '#FEE2E2' },
          pingStatus === 'TESTING' && { backgroundColor: '#EFF6FF' },
        ]}>
          <Text style={[
            styles.statusBadgeText,
            pingStatus === 'SUCCESS' && { color: '#087A50' },
            pingStatus === 'FAILED' && { color: '#DC2626' },
            pingStatus === 'TESTING' && { color: '#2563EB' },
          ]}>
            {pingStatus === 'SUCCESS' ? `● ${pingMessage}` :
             pingStatus === 'FAILED' ? `● ${pingMessage}` :
             pingStatus === 'TESTING' ? 'Testing...' : '● Standalone / Offline'}
          </Text>
        </View>
      </View>

      <View style={[styles.serverCard, { backgroundColor: cardBg, borderColor }]}>
        <Text style={[styles.serverInputLabel, { color: textSecondary }]}>FASTAPI BACKEND ENDPOINT</Text>
        <TextInput
          style={[styles.serverInput, { color: textPrimary, borderColor, backgroundColor: isDark ? '#0F172A' : '#F8FAFC' }]}
          value={serverUrl}
          onChangeText={setServerUrl}
          placeholder="http://192.168.31.228:8000"
          placeholderTextColor="#94A3B8"
          autoCapitalize="none"
          autoCorrect={false}
        />

        <View style={styles.serverPresetRow}>
          <TouchableOpacity
            style={styles.serverPresetBtn}
            onPress={() => {
              const url = 'http://192.168.31.228:8000';
              setServerUrl(url);
              handleSaveServerUrl(url);
              handleTestConnection(url);
            }}
            activeOpacity={0.7}
          >
            <Text style={styles.serverPresetBtnText}>LAN (192.168.31.228)</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.serverPresetBtn}
            onPress={() => {
              const url = 'http://127.0.0.1:8000';
              setServerUrl(url);
              handleSaveServerUrl(url);
              handleTestConnection(url);
            }}
            activeOpacity={0.7}
          >
            <Text style={styles.serverPresetBtnText}>Localhost</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.serverActionRow}>
          <TouchableOpacity
            style={[styles.testConnBtn, pingStatus === 'TESTING' && { opacity: 0.7 }]}
            onPress={() => handleTestConnection()}
            disabled={pingStatus === 'TESTING'}
            activeOpacity={0.8}
          >
            {pingStatus === 'TESTING' ? (
              <ActivityIndicator size="small" color="#2563EB" />
            ) : (
              <Text style={styles.testConnBtnText}>⚡ Test Connection</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.saveEndpointBtn}
            onPress={() => handleSaveServerUrl()}
            activeOpacity={0.8}
          >
            <Text style={styles.saveEndpointBtnText}>Save Endpoint</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Workspace Switcher */}
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionHeading, { color: textSecondary }]}>ACTIVE TENANT WORKSPACE</Text>
      </View>

      <View style={[styles.workspacesCard, { backgroundColor: cardBg, borderColor }]}>
        {(workspaces.length > 0
          ? workspaces.map((w) => ({
              id: w.tenant_id,
              name: w.tenant_name,
              desc: `Role: ${w.role || 'MEMBER'}`,
            }))
          : [
              { id: undefined, name: activeWorkspace || 'Personal', desc: 'Current active ledger workspace' },
            ]
        ).map((ws, i) => {
          const isSelected = activeWorkspace === ws.name;
          return (
            <TouchableOpacity
              key={ws.id || ws.name}
              style={[styles.wsRow, i > 0 && [styles.wsRowBorder, { borderTopColor: borderColor }]]}
              onPress={() => {
                onSelectWorkspace(ws.name, ws.id);
              }}
              activeOpacity={0.7}
            >
              <View style={styles.wsInfoCol}>
                <Text style={[styles.wsName, { color: textPrimary }, isSelected && styles.wsNameActive]}>
                  {ws.name}
                </Text>
                <Text style={[styles.wsDesc, { color: textSecondary }]}>{ws.desc}</Text>
              </View>
              {isSelected ? (
                <View style={styles.activeCheckPill}>
                  <Text style={styles.activeCheckText}>ACTIVE</Text>
                </View>
              ) : (
                <Text style={styles.selectArrow}>›</Text>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Active Device Sessions */}
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionHeading, { color: textSecondary }]}>ACTIVE AUTHORIZED SESSIONS</Text>
        <Text style={[styles.sectionSub, { color: textSecondary }]}>
          {sessions.length > 0 ? `${sessions.length} ${sessions.length === 1 ? 'Session' : 'Sessions'}` : 'Current Device'}
        </Text>
      </View>

      <View style={[styles.sessionsCard, { backgroundColor: cardBg, borderColor }]}>
        {sessions.length === 0 ? (
          <View style={styles.sessionItem}>
            <View style={styles.deviceIconBox}>
              <Text style={styles.deviceIcon}>📱</Text>
            </View>
            <View style={styles.sessionTextCol}>
              <View style={styles.sessionTitleRow}>
                <Text style={[styles.deviceName, { color: textPrimary }]}>Current Device Session</Text>
                <View style={styles.currentDevicePill}>
                  <Text style={styles.currentDeviceText}>THIS DEVICE</Text>
                </View>
              </View>
              <Text style={[styles.sessionMeta, { color: textSecondary }]}>
                Authenticated local keyStore enclave
              </Text>
            </View>
          </View>
        ) : (
          sessions.map((sess, idx) => (
            <React.Fragment key={sess.id || idx}>
              {idx > 0 && <View style={[styles.sessionDivider, { backgroundColor: borderColor }]} />}
              <View style={styles.sessionItem}>
                <View style={styles.deviceIconBox}>
                  <Text style={styles.deviceIcon}>
                    {(sess.device_name || sess.user_agent || '').toLowerCase().includes('mobile') || (sess.device_name || '').toLowerCase().includes('android') ? '📱' : '💻'}
                  </Text>
                </View>
                <View style={styles.sessionTextCol}>
                  <View style={styles.sessionTitleRow}>
                    <Text style={[styles.deviceName, { color: textPrimary }]} numberOfLines={1}>
                      {sess.device_name || sess.user_agent || 'Authenticated Client'}
                    </Text>
                    {sess.is_current ? (
                      <View style={styles.currentDevicePill}>
                        <Text style={styles.currentDeviceText}>THIS DEVICE</Text>
                      </View>
                    ) : (
                      <TouchableOpacity onPress={() => handleRevokeSession(sess.id)} activeOpacity={0.7}>
                        <Text style={styles.revokeText}>Revoke</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  <Text style={[styles.sessionMeta, { color: textSecondary }]}>
                    {sess.ip_address || 'Secure IP'} • {sess.last_active_at ? String(sess.last_active_at).split('T')[0] : 'Active'}
                  </Text>
                </View>
              </View>
            </React.Fragment>
          ))
        )}
      </View>

      {/* Cryptographic Audit Trail Log */}
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionHeading, { color: textSecondary }]}>CRYPTOGRAPHIC AUDIT LOG</Text>
        <Text style={[styles.sectionSub, { color: textSecondary }]}>{auditLogs.length} Events</Text>
      </View>

      <View style={[styles.auditLogCard, { backgroundColor: cardBg, borderColor }]}>
        {auditLogs.length === 0 ? (
          <View style={{ padding: 24, alignItems: 'center' }}>
            <Text style={{ fontSize: 24, marginBottom: 8 }}>🔒</Text>
            <Text style={{ fontSize: 13, fontWeight: '700', color: textPrimary, marginBottom: 4 }}>
              Cryptographic Hash Chain Initialized
            </Text>
            <Text style={{ fontSize: 11, color: textSecondary, textAlign: 'center', lineHeight: 16 }}>
              Every financial mutation and double-entry transaction generates an immutable SHA-256 block here.
            </Text>
          </View>
        ) : (
          auditLogs.slice(0, 15).map((item, i) => (
            <View key={item.id || i} style={[styles.auditLogRow, i > 0 && [styles.auditLogRowBorder, { borderTopColor: borderColor }]]}>
              <View style={styles.auditLogTop}>
                <Text style={[styles.auditActor, { color: textPrimary }]}>{item.actor_email || item.actor || 'System'}</Text>
                <Text style={[styles.auditTime, { color: textSecondary }]}>
                  {item.created_at ? String(item.created_at).replace('T', ' ').slice(0, 16) : item.timestamp || 'Recent'}
                </Text>
              </View>
              <Text style={styles.auditAction}>{item.action || item.event_type}</Text>
              {Boolean(item.details || item.resource_type) && (
                <Text style={[styles.auditDetails, { color: textSecondary }]}>
                  {typeof item.details === 'string' ? item.details : item.resource_type || 'Ledger event'}
                </Text>
              )}
              {Boolean(item.hash || item.correlation_id) && (
                <Text style={styles.auditHashText}>Ref: {item.hash || item.correlation_id}</Text>
              )}
            </View>
          ))
        )}
      </View>

      {/* Account & Session Security / Logout */}
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionHeading, { color: textSecondary }]}>ACCOUNT & ACTIVE SESSION</Text>
      </View>

      <View style={[styles.sessionLogoutCard, { backgroundColor: cardBg, borderColor }]}>
        <View style={styles.sessionUserRow}>
          <View style={styles.sessionAvatar}>
            <Text style={styles.sessionAvatarText}>{displayInitials}</Text>
          </View>
          <View style={styles.sessionInfoCol}>
            <Text style={[styles.sessionUserName, { color: textPrimary }]}>{userName}</Text>
            <Text style={[styles.sessionUserEmail, { color: textSecondary }]}>
              {userEmail || 'Verified Session Enclave'}
            </Text>
            <Text style={[styles.sessionUserRole, { color: textSecondary }]}>
              Workspace &bull; {activeWorkspace}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.sessionLogoutBtn}
          onPress={() => {
            onLogout?.();
            onShowToast('Session revoked. Logged out securely.');
          }}
          activeOpacity={0.8}
        >
          <Text style={styles.sessionLogoutBtnIcon}>🚪</Text>
          <Text style={styles.sessionLogoutBtnText}>Log Out / Lock Session</Text>
        </TouchableOpacity>
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.borderLight,
    marginBottom: 16,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingRight: 8,
  },
  backArrow: {
    fontSize: 22,
    color: theme.colors.primary,
    fontWeight: '700',
    marginTop: -2,
  },
  backLabel: {
    fontSize: 14,
    color: theme.colors.primary,
    fontWeight: '600',
  },
  screenTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  topRightBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: theme.colors.primaryAlpha10,
    borderWidth: 1,
    borderColor: theme.colors.primary,
  },
  topRightBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  heroCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 20,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  lockIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockIcon: {
    fontSize: 20,
  },
  heroTextCol: {
    flex: 1,
  },
  heroTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  heroSub: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  switchTextCol: {
    flex: 1,
    paddingRight: 12,
  },
  switchTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  switchSub: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: theme.colors.borderLight,
    marginVertical: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    marginTop: 4,
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.textTertiary,
    letterSpacing: 0.8,
  },
  sectionSub: {
    fontSize: 11,
    color: theme.colors.textSecondary,
  },
  workspacesCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  wsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  wsRowBorder: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  wsInfoCol: {
    flex: 1,
  },
  wsName: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  wsNameActive: {
    color: theme.colors.primaryDark,
  },
  wsDesc: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  activeCheckPill: {
    backgroundColor: theme.colors.primaryAlpha10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  activeCheckText: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  selectArrow: {
    fontSize: 18,
    color: theme.colors.textTertiary,
  },
  sessionsCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 16,
    marginBottom: 20,
  },
  sessionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  deviceIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: theme.colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deviceIcon: {
    fontSize: 18,
  },
  sessionTextCol: {
    flex: 1,
  },
  sessionTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  deviceName: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.textPrimary,
  },
  currentDevicePill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  currentDeviceText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#15803D',
  },
  revokeText: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.danger,
  },
  sessionMeta: {
    fontSize: 10,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  sessionDivider: {
    height: 1,
    backgroundColor: theme.colors.borderLight,
    marginVertical: 12,
  },
  auditLogCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  auditLogRow: {
    paddingVertical: 12,
  },
  auditLogRowBorder: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderLight,
  },
  auditLogTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  auditActor: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.primaryDark,
  },
  auditTime: {
    fontSize: 10,
    color: theme.colors.textTertiary,
  },
  auditAction: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.textPrimary,
  },
  auditDetails: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  auditHashText: {
    fontSize: 9,
    fontFamily: 'Courier',
    color: theme.colors.textTertiary,
    marginTop: 4,
  },
  sessionLogoutCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 20,
  },
  sessionUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  sessionAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sessionAvatarText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  sessionInfoCol: {
    flex: 1,
  },
  sessionUserName: {
    fontSize: 14,
    fontWeight: '800',
    color: theme.colors.textPrimary,
  },
  sessionUserEmail: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    marginVertical: 1,
  },
  sessionUserRole: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  sessionLogoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingVertical: 12,
    borderRadius: 12,
  },
  sessionLogoutBtnIcon: {
    fontSize: 14,
  },
  sessionLogoutBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#DC2626',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  serverCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: theme.colors.borderLight,
    padding: 16,
    marginBottom: 20,
  },
  serverInputLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: theme.colors.textSecondary,
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  serverInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: theme.colors.textPrimary,
    fontFamily: 'monospace',
    marginBottom: 10,
  },
  serverPresetRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  serverPresetBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  serverPresetBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  serverActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  testConnBtn: {
    flex: 1,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  testConnBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  saveEndpointBtn: {
    flex: 1,
    backgroundColor: theme.colors.primary,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveEndpointBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

