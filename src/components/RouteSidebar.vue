<script setup lang="ts">
import { computed } from 'vue';
import FolderGroup from './FolderGroup.vue';
import RouteItem from './RouteItem.vue';
import type { MockFolder, MockRoute } from '../types';
import {
  addFolder,
  config,
  createRoute,
  expandedFolders,
  searchQuery,
  toast,
} from '../stores/mockoon';

interface FolderView {
  folder: MockFolder;
  routes: MockRoute[];
  isOpen: boolean;
  forceOpen: boolean;
}

const orderedFolders = computed<MockFolder[]>(() => {
  const cfg = config.value;
  if (!cfg) return [];
  const folders = cfg.folders || [];
  const folderMap = new Map(folders.map((f) => [f.uuid, f]));
  const ordered: MockFolder[] = [];
  (cfg.rootChildren || []).forEach((item) => {
    if (item.type === 'folder' && folderMap.has(item.uuid)) {
      ordered.push(folderMap.get(item.uuid)!);
    }
  });
  folders.forEach((f) => {
    if (!ordered.includes(f)) ordered.push(f);
  });
  return ordered;
});

function matchesRoute(r: MockRoute, q: string): boolean {
  if (!q) return true;
  return `${r.method} ${r.endpoint} ${r.documentation || ''}`.toLowerCase().includes(q);
}

const folderViews = computed<FolderView[]>(() => {
  const cfg = config.value;
  if (!cfg) return [];
  const q = searchQuery.value.trim().toLowerCase();
  const routeMap = new Map(cfg.routes.map((r) => [r.uuid, r]));
  const views: FolderView[] = [];

  orderedFolders.value.forEach((fld) => {
    const childRoutes = (fld.children || [])
      .filter((c) => c.type === 'route' && routeMap.has(c.uuid))
      .map((c) => routeMap.get(c.uuid)!);
    const nameMatch = Boolean(q && fld.name.toLowerCase().includes(q));
    const filteredChildren = nameMatch ? childRoutes : childRoutes.filter((r) => matchesRoute(r, q));
    if (q && !nameMatch && filteredChildren.length === 0) return;
    views.push({
      folder: fld,
      routes: filteredChildren,
      isOpen: Boolean(q) || expandedFolders.value.has(fld.uuid),
      forceOpen: Boolean(q),
    });
  });
  return views;
});

const rootRoutes = computed<MockRoute[]>(() => {
  const cfg = config.value;
  if (!cfg) return [];
  const q = searchQuery.value.trim().toLowerCase();
  const rendered = new Set<string>();
  (cfg.folders || []).forEach((fld) => {
    (fld.children || []).forEach((c) => {
      if (c.type === 'route') rendered.add(c.uuid);
    });
  });
  return cfg.routes.filter((r) => !rendered.has(r.uuid) && matchesRoute(r, q));
});

const visibleCount = computed<number>(() => {
  let count = rootRoutes.value.length;
  folderViews.value.forEach((v) => {
    count += v.routes.length;
  });
  return count;
});

function onAddFolder(): void {
  const name = window.prompt('Nama folder baru:');
  if (!name || !name.trim()) return;
  addFolder(name.trim());
  toast(`Folder "${name.trim()}" dibuat!`);
}
</script>

<template>
  <aside class="sidebar">
    <div class="sidebar-head">
      <input id="search-inp" v-model="searchQuery" type="search" class="inp" placeholder="Cari folder, route, atau method..." />
      <div class="row" style="justify-content: space-between">
        <span id="route-count" style="font-size: 0.76rem; color: var(--muted)">
          {{ visibleCount }} routes · {{ config?.folders?.length || 0 }} folders
        </span>
        <div class="row" style="gap: 0.35rem">
          <button id="btn-add-folder" class="btn btn-xs" @click="onAddFolder">+ Folder</button>
          <button id="btn-add-route" class="btn btn-emerald btn-xs" @click="createRoute('')">+ Route</button>
        </div>
      </div>
    </div>
    <div id="route-list" class="route-list">
      <FolderGroup
        v-for="v in folderViews"
        :key="v.folder.uuid"
        :folder-uuid="v.folder.uuid"
        :folder-name="v.folder.name"
        :routes="v.routes"
        :is-open="v.isOpen"
        :force-open="v.forceOpen"
      />
      <RouteItem v-for="r in rootRoutes" :key="r.uuid" :route="r" />
    </div>
  </aside>
</template>
