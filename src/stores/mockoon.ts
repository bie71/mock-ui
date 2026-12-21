import { computed, ref } from 'vue';
import { api, onUnauthorized } from '../lib/api';
import { moveRouteInTreeData } from '../lib/tree';
import type { ActiveUser, MockConfig, MockFolder, MockResponse, MockRoute, Session } from '../types';

const emptySession = (): Session => ({ authenticated: false, user: null, role: null, permissions: null });

export const session = ref<Session>(emptySession());
export const config = ref<MockConfig | null>(null);
export const selectedRouteUuid = ref<string | null>(null);
export const selectedRespIdx = ref(0);
export const dirty = ref(false);
export const expandedFolders = ref(new Set<string>());
export const searchQuery = ref('');
export const toastMsg = ref('');
export const logsOpen = ref(false);
export const logsText = ref('');
export const logsLoading = ref(false);
export const saving = ref(false);
export const activeUsers = ref<ActiveUser[]>([]);
export const activeUsersOpen = ref(false);
export const draggingRouteUuid = ref<string | null>(null);

let presenceTimer: ReturnType<typeof setInterval> | undefined;

export async function fetchActiveUsers(): Promise<void> {
  if (!session.value.authenticated) return;
  try {
    const res = await api('/api/active-users');
    if (!res.ok) return;
    const data = (await res.json()) as { active?: ActiveUser[] };
    activeUsers.value = Array.isArray(data.active) ? data.active : [];
  } catch {
    /* ignore transient presence errors */
  }
}

function startPresencePolling(): void {
  if (presenceTimer) clearInterval(presenceTimer);
  void fetchActiveUsers();
  presenceTimer = setInterval(() => {
    void fetchActiveUsers();
  }, 15000);
}

function stopPresencePolling(): void {
  if (presenceTimer) clearInterval(presenceTimer);
  presenceTimer = undefined;
  activeUsers.value = [];
  activeUsersOpen.value = false;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export function toast(msg: string): void {
  toastMsg.value = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastMsg.value = '';
  }, 3000);
}

export const selectedRoute = computed<MockRoute | null>(() => {
  if (!config.value) return null;
  return config.value.routes.find((r) => r.uuid === selectedRouteUuid.value) || null;
});

export const selectedResponse = computed<MockResponse | null>(() => {
  const route = selectedRoute.value;
  if (!route || !route.responses?.length) return null;
  return route.responses[selectedRespIdx.value] || route.responses[0];
});

export const selectedFolderUuid = computed<string>(() => {
  const routeUuid = selectedRouteUuid.value;
  if (!routeUuid || !config.value) return '';
  return getRouteFolderUuid(routeUuid);
});

export function can(perm: string): boolean {
  if (!session.value.authenticated) return false;
  if (session.value.role === 'admin') return true;
  return Boolean(session.value.permissions && session.value.permissions[perm]);
}

export function markDirty(): void {
  dirty.value = true;
}

export function ensureTreeArrays(): void {
  const cfg = config.value;
  if (!cfg) return;
  if (!Array.isArray(cfg.folders)) cfg.folders = [];
  if (!Array.isArray(cfg.rootChildren)) {
    cfg.rootChildren = [
      ...cfg.folders.map((f) => ({ type: 'folder' as const, uuid: f.uuid })),
      ...cfg.routes.map((r) => ({ type: 'route' as const, uuid: r.uuid })),
    ];
  }
}

export function getRouteFolderUuid(routeUuid: string): string {
  const cfg = config.value;
  if (!cfg) return '';
  const folder = (cfg.folders || []).find((fld) =>
    (fld.children || []).some((c) => c.type === 'route' && c.uuid === routeUuid)
  );
  return folder ? folder.uuid : '';
}

export function ensureResponses(route: MockRoute): void {
  if (!Array.isArray(route.responses)) route.responses = [];
  if (!route.responses.length) {
    route.responses.push({
      uuid: crypto.randomUUID(),
      body: '{}',
      latency: 0,
      statusCode: 200,
      label: 'Default',
      headers: [],
      rules: [],
      default: true,
    });
  }
  if (selectedRespIdx.value >= route.responses.length) selectedRespIdx.value = 0;
}

export function moveRouteToFolder(routeUuid: string, targetFolderUuid: string): void {
  const cfg = config.value;
  if (!cfg) return;
  ensureTreeArrays();
  cfg.rootChildren = (cfg.rootChildren || []).filter((c) => !(c.type === 'route' && c.uuid === routeUuid));
  cfg.folders!.forEach((f) => {
    f.children = (f.children || []).filter((c) => !(c.type === 'route' && c.uuid === routeUuid));
  });
  if (targetFolderUuid) {
    const fld = cfg.folders!.find((f) => f.uuid === targetFolderUuid);
    if (fld) {
      fld.children = fld.children || [];
      fld.children.unshift({ type: 'route', uuid: routeUuid });
      expandedFolders.value.add(targetFolderUuid);
    }
  } else {
    cfg.rootChildren.unshift({ type: 'route', uuid: routeUuid });
  }
  markDirty();
}

export function moveRouteIntoContainer(routeUuid: string, targetFolderUuid: string): void {
  const cfg = config.value;
  if (!cfg) return;
  ensureTreeArrays();
  if (!moveRouteInTreeData(cfg.rootChildren!, cfg.folders || [], routeUuid, targetFolderUuid)) return;
  if (targetFolderUuid) expandedFolders.value.add(targetFolderUuid);
  markDirty();
}

export function moveRouteNextToRoute(
  routeUuid: string,
  targetRouteUuid: string,
  position: 'before' | 'after'
): void {
  const cfg = config.value;
  if (!cfg || routeUuid === targetRouteUuid) return;
  ensureTreeArrays();
  let folderUuid = '';
  const inRoot = (cfg.rootChildren || []).some((c) => c.type === 'route' && c.uuid === targetRouteUuid);
  if (!inRoot) {
    const owner = (cfg.folders || []).find((f) =>
      (f.children || []).some((c) => c.type === 'route' && c.uuid === targetRouteUuid)
    );
    if (!owner) return;
    folderUuid = owner.uuid;
  }
  if (
    !moveRouteInTreeData(cfg.rootChildren!, cfg.folders || [], routeUuid, folderUuid, {
      uuid: targetRouteUuid,
      position,
    })
  ) {
    return;
  }
  if (folderUuid) expandedFolders.value.add(folderUuid);
  markDirty();
}

export function createRoute(folderUuid = ''): void {
  const cfg = config.value;
  if (!cfg) return;
  ensureTreeArrays();
  const uuid = crypto.randomUUID();
  const newRoute: MockRoute = {
    uuid,
    type: 'http',
    documentation: '',
    method: 'get',
    endpoint: 'api/new-endpoint',
    responses: [
      {
        uuid: crypto.randomUUID(),
        body: '{\n  "status": true,\n  "message": "OK"\n}',
        latency: 0,
        statusCode: 200,
        label: 'Default',
        headers: [],
        filePath: '',
        sendFileAsBody: false,
        rules: [],
        rulesOperator: 'OR',
        disableTemplating: false,
        fallbackTo404: false,
        default: true,
        crudKey: 'id',
        callbacks: [],
      },
    ],
    responseMode: null,
    streamingMode: null,
    streamingInterval: 0,
  };
  cfg.routes.unshift(newRoute);
  moveRouteToFolder(uuid, folderUuid);
  selectedRouteUuid.value = uuid;
  selectedRespIdx.value = 0;
}

export function deleteRoute(uuid: string): void {
  const cfg = config.value;
  if (!cfg) return;
  ensureTreeArrays();
  cfg.routes = cfg.routes.filter((r) => r.uuid !== uuid);
  cfg.rootChildren = (cfg.rootChildren || []).filter((c) => !(c.type === 'route' && c.uuid === uuid));
  cfg.folders!.forEach((f) => {
    f.children = (f.children || []).filter((c) => !(c.type === 'route' && c.uuid === uuid));
  });
  selectedRouteUuid.value = cfg.routes[0]?.uuid || null;
  selectedRespIdx.value = 0;
  markDirty();
}

export function addFolder(name: string): void {
  const cfg = config.value;
  if (!cfg) return;
  ensureTreeArrays();
  const uuid = crypto.randomUUID();
  const folder: MockFolder = { uuid, name, children: [] };
  cfg.folders!.unshift(folder);
  cfg.rootChildren!.unshift({ type: 'folder', uuid });
  expandedFolders.value.add(uuid);
  markDirty();
}

export function renameFolder(uuid: string, name: string): void {
  const cfg = config.value;
  if (!cfg) return;
  const fld = (cfg.folders || []).find((f) => f.uuid === uuid);
  if (!fld) return;
  fld.name = name;
  markDirty();
}

export function deleteFolder(uuid: string): void {
  const cfg = config.value;
  if (!cfg) return;
  ensureTreeArrays();
  const fld = (cfg.folders || []).find((f) => f.uuid === uuid);
  if (!fld) return;
  (fld.children || []).forEach((c) => {
    if (c.type === 'route') cfg.rootChildren!.push({ type: 'route', uuid: c.uuid });
  });
  cfg.folders = cfg.folders!.filter((f) => f.uuid !== uuid);
  cfg.rootChildren = cfg.rootChildren!.filter((c) => !(c.type === 'folder' && c.uuid === uuid));
  markDirty();
}

export function addResponse(): void {
  const route = selectedRoute.value;
  if (!route) return;
  ensureResponses(route);
  route.responses.push({
    uuid: crypto.randomUUID(),
    body: '{\n  "status": true\n}',
    latency: 0,
    statusCode: 200,
    label: 'New',
    headers: [],
    rules: [],
    rulesOperator: 'OR',
    default: false,
  });
  selectedRespIdx.value = route.responses.length - 1;
  markDirty();
}

export function deleteSelectedResponse(): void {
  const route = selectedRoute.value;
  if (!route || route.responses.length <= 1) return;
  route.responses.splice(selectedRespIdx.value, 1);
  selectedRespIdx.value = 0;
  markDirty();
}

export function setDefaultResponse(): void {
  const route = selectedRoute.value;
  if (!route) return;
  route.responses.forEach((x, idx) => {
    x.default = idx === selectedRespIdx.value;
  });
  markDirty();
}

export function selectRoute(uuid: string): void {
  selectedRouteUuid.value = uuid;
  selectedRespIdx.value = 0;
}

export function resetState(): void {
  stopPresencePolling();
  draggingRouteUuid.value = null;
  session.value = emptySession();
  config.value = null;
  selectedRouteUuid.value = null;
  selectedRespIdx.value = 0;
  dirty.value = false;
  expandedFolders.value = new Set();
  searchQuery.value = '';
  logsOpen.value = false;
  logsText.value = '';
}

onUnauthorized(() => {
  resetState();
});

export async function init(): Promise<void> {
  try {
    const res = await api('/api/me');
    const me = (await res.json()) as Session;
    session.value = me;
    if (!me.authenticated) return;
    await loadConfig();
    startPresencePolling();
  } catch {
    resetState();
  }
}

export async function login(username: string, password: string): Promise<string | null> {
  const res = await api('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return (data as { error?: string }).error || 'Login gagal';
  session.value = {
    authenticated: true,
    user: (data as { user?: string }).user || username,
    role: (data as { role?: string }).role || 'mock_user',
    permissions: (data as { permissions?: Record<string, boolean> }).permissions || {},
  };
  await loadConfig();
  startPresencePolling();
  return null;
}

export async function logout(): Promise<void> {
  try {
    await api('/api/logout', { method: 'POST' });
  } catch {
    /* ignore */
  }
  resetState();
}

export async function loadConfig(): Promise<void> {
  const res = await api('/api/config');
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    toast((data as { error?: string }).error || 'Gagal memuat konfigurasi');
    return;
  }
  const parsed = (await res.json()) as MockConfig;
  config.value = parsed;
  ensureTreeArrays();
  dirty.value = false;
  if (!selectedRouteUuid.value && parsed.routes.length) {
    selectedRouteUuid.value = parsed.routes[0].uuid;
    const firstFolder = getRouteFolderUuid(selectedRouteUuid.value);
    if (firstFolder) expandedFolders.value.add(firstFolder);
  }
  selectedRespIdx.value = 0;
  const route = selectedRoute.value;
  if (route) ensureResponses(route);
}

export async function save(): Promise<void> {
  if (!config.value) return;
  saving.value = true;
  try {
    const res = await api('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config.value),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data as { error?: string }).error || 'Gagal menyimpan');
    dirty.value = false;
    toast('Tersimpan & Mockoon berhasil di-reload!');
  } catch (err) {
    toast('Error: ' + (err instanceof Error ? err.message : String(err)));
  } finally {
    saving.value = false;
  }
}

export function exportJson(): void {
  if (!config.value) return;
  const blob = new Blob([JSON.stringify(config.value, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'mockoon.json';
  a.click();
  URL.revokeObjectURL(a.href);
}

export async function importJsonText(text: string): Promise<void> {
  try {
    const parsed = JSON.parse(text) as MockConfig;
    if (!Array.isArray(parsed.routes)) throw new Error('File bukan format mockoon.json');
    config.value = parsed;
    ensureTreeArrays();
    selectedRouteUuid.value = parsed.routes[0]?.uuid || null;
    selectedRespIdx.value = 0;
    markDirty();
    toast('File di-import. Klik "Save & Reload Mockoon" untuk menerapkan!');
  } catch (err) {
    toast('Import gagal: ' + (err instanceof Error ? err.message : String(err)));
  }
}

export async function fetchLogs(): Promise<void> {
  logsLoading.value = true;
  logsText.value = 'Memuat log...';
  try {
    const res = await api('/api/logs');
    const data = (await res.json()) as { logs?: string; error?: string };
    if (!res.ok) throw new Error(data.error || 'Gagal memuat log');
    logsText.value = data.logs || '(Log kosong)';
  } catch (err) {
    logsText.value = 'Error: ' + (err instanceof Error ? err.message : String(err));
  } finally {
    logsLoading.value = false;
  }
}

export async function openLogs(): Promise<void> {
  logsOpen.value = true;
  await fetchLogs();
}

export async function clearLogs(): Promise<void> {
  await api('/api/logs/clear', { method: 'POST' });
  logsText.value = '(Log kosong)';
  toast('Log dibersihkan!');
}
