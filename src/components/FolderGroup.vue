<script setup lang="ts">
import { ref } from 'vue';
import RouteItem from './RouteItem.vue';
import type { MockRoute } from '../types';
import {
  createRoute,
  deleteFolder,
  draggingRouteUuid,
  expandedFolders,
  moveRouteIntoContainer,
  renameFolder,
} from '../stores/mockoon';

const props = defineProps<{
  folderUuid: string;
  folderName: string;
  routes: MockRoute[];
  isOpen: boolean;
  forceOpen: boolean;
}>();

const dragOver = ref(false);

function toggle(): void {
  if (props.forceOpen) return;
  if (expandedFolders.value.has(props.folderUuid)) expandedFolders.value.delete(props.folderUuid);
  else expandedFolders.value.add(props.folderUuid);
}

function onAddRoute(e: Event): void {
  e.stopPropagation();
  createRoute(props.folderUuid);
}

function onRename(e: Event): void {
  e.stopPropagation();
  const newName = window.prompt('Nama folder baru:', props.folderName);
  if (newName && newName.trim()) renameFolder(props.folderUuid, newName.trim());
}

function onDelete(e: Event): void {
  e.stopPropagation();
  if (!window.confirm(`Hapus folder "${props.folderName}"? (Semua route di dalamnya akan dipindah ke Root, tidak dihapus)`)) return;
  deleteFolder(props.folderUuid);
}

function onDragOver(e: DragEvent): void {
  if (!draggingRouteUuid.value) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  dragOver.value = true;
}

function onDragLeave(e: DragEvent): void {
  const el = e.currentTarget as HTMLElement;
  if (!el.contains(e.relatedTarget as Node | null)) dragOver.value = false;
}

function onDrop(e: DragEvent): void {
  const dragged = draggingRouteUuid.value;
  if (!dragged) return;
  e.preventDefault();
  e.stopPropagation();
  draggingRouteUuid.value = null;
  dragOver.value = false;
  moveRouteIntoContainer(dragged, props.folderUuid);
}
</script>

<template>
  <div class="folder-group">
    <div
      class="folder-header"
      :class="{ 'drop-target': dragOver }"
      @dragover="onDragOver"
      @dragleave="onDragLeave"
      @drop="onDrop"
    >
      <button type="button" class="folder-toggle" @click="toggle">
        <span>{{ isOpen ? '▾' : '▸' }}</span>
        <span>📁</span>
        <span class="folder-name">{{ folderName }}</span>
        <span class="folder-cnt">({{ routes.length }})</span>
      </button>
      <span class="folder-actions">
        <button type="button" class="icon-btn" title="Tambah route ke folder ini" @click="onAddRoute">+</button>
        <button type="button" class="icon-btn" title="Rename folder" @click="onRename">✎</button>
        <button type="button" class="icon-btn del" title="Hapus folder (route dipindah ke root)" @click="onDelete">✕</button>
      </span>
    </div>

    <div v-if="isOpen" class="folder-children">
      <RouteItem v-for="r in routes" :key="r.uuid" :route="r" />
      <div
        v-if="!routes.length"
        style="font-size: 0.74rem; color: var(--muted); padding: 0.35rem 0.5rem"
      >(Folder kosong)</div>
    </div>
  </div>
</template>
