<script setup lang="ts">
import { ref } from 'vue';
import {
  activeUsers,
  activeUsersOpen,
  config,
  dirty,
  exportJson,
  importJsonText,
  logout,
  openLogs,
  save,
  saving,
} from '../stores/mockoon';

const fileInput = ref<HTMLInputElement | null>(null);

function pickImport(): void {
  fileInput.value?.click();
}

async function onImportChange(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  await importJsonText(await file.text());
  input.value = '';
}
</script>

<template>
  <header class="topbar">
    <div class="brand">
      <span>Mockoon Manager</span>
      <span id="env-name" class="pill">
        {{ config?.name || 'Mockoon' }} ({{ config?.routes.length || 0 }} routes)
      </span>
      <span
        id="dirty-pill"
        class="pill"
        :style="{
          display: dirty ? 'inline-block' : 'none',
          background: 'rgba(245,158,11,0.18)',
          color: '#fbbf24',
          borderColor: 'rgba(245,158,11,0.4)',
        }"
      >Belum Disimpan</span>
    </div>
    <div class="topbar-actions">
      <button id="btn-active-users" class="btn" title="Lihat user yang sedang aktif" @click="activeUsersOpen = true">
        <span class="online-dot" aria-hidden="true"></span>
        {{ activeUsers.length }} Online
      </button>
      <button id="btn-logs" class="btn" @click="openLogs">Logs</button>
      <button id="btn-export" class="btn" @click="exportJson">Export JSON</button>
      <button id="btn-import" class="btn" @click="pickImport">Import JSON</button>
      <input id="import-file" ref="fileInput" type="file" accept=".json" style="display: none" @change="onImportChange" />
      <button id="btn-save" class="btn btn-primary" :disabled="saving" @click="save">
        {{ saving ? 'Menyimpan & Reload...' : 'Save & Reload Mockoon' }}
      </button>
      <button id="btn-logout" class="btn btn-danger" @click="logout">Logout</button>
    </div>
  </header>
</template>
