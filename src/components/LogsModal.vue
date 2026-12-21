<script setup lang="ts">
import { clearLogs, fetchLogs, logsOpen, logsText } from '../stores/mockoon';

function onClear(): void {
  void clearLogs();
}
</script>

<template>
  <div v-if="logsOpen" id="logs-modal" class="modal-bg" style="display: flex">
    <div class="modal-box">
      <div class="modal-head">
        <strong>Container Logs</strong>
        <div class="row" style="gap: 0.4rem">
          <button id="btn-refresh-logs" class="btn btn-xs" @click="fetchLogs">Refresh</button>
          <button id="btn-clear-logs" class="btn btn-danger btn-xs" @click="onClear">Hapus Log</button>
          <button id="btn-close-logs" class="btn btn-xs" @click="logsOpen = false">✕ Tutup</button>
        </div>
      </div>
      <pre id="logs-content" class="modal-body">{{ logsText }}</pre>
    </div>
  </div>
</template>
