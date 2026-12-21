<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { activeUsers, activeUsersOpen, fetchActiveUsers } from '../stores/mockoon';

const now = ref(Date.now());
let tick: ReturnType<typeof setInterval> | undefined;

function relativeTime(iso: string): string {
  const diff = Math.max(0, now.value - new Date(iso).getTime());
  const sec = Math.round(diff / 1000);
  if (sec < 5) return 'baru saja';
  if (sec < 60) return `${sec} dtk lalu`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} mnt lalu`;
  return `${Math.floor(min / 60)} jam lalu`;
}

onMounted(() => {
  void fetchActiveUsers();
  tick = setInterval(() => {
    now.value = Date.now();
  }, 5000);
});

onUnmounted(() => {
  if (tick) clearInterval(tick);
});
</script>

<template>
  <div
    v-if="activeUsersOpen"
    id="active-users-modal"
    class="modal-bg"
    style="display: flex"
    @click.self="activeUsersOpen = false"
  >
    <div class="modal-box" style="max-width: 520px">
      <div class="modal-head">
        <strong>Active Users <span class="pill">{{ activeUsers.length }} online</span></strong>
        <div class="row" style="gap: 0.4rem">
          <button id="btn-refresh-active-users" class="btn btn-xs" @click="fetchActiveUsers">Refresh</button>
          <button id="btn-close-active-users" class="btn btn-xs" @click="activeUsersOpen = false">✕ Tutup</button>
        </div>
      </div>
      <div class="modal-body" style="font-family: var(--sans); white-space: normal">
        <div v-if="!activeUsers.length" class="active-users-empty">Tidak ada user aktif saat ini.</div>
        <div v-for="u in activeUsers" :key="u.username" class="active-user-row">
          <span class="online-dot" aria-hidden="true"></span>
          <div class="active-user-main">
            <div class="active-user-name">
              <strong>{{ u.username }}</strong>
              <span v-if="u.current" class="pill" style="background: rgba(56,189,248,0.15); color: var(--cyan); border-color: rgba(56,189,248,0.35)">kamu</span>
              <span class="active-user-role">{{ u.role }}</span>
            </div>
            <div class="active-user-meta">Terakhir aktif {{ relativeTime(u.lastSeen) }}</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
