<script setup lang="ts">
import { onMounted } from 'vue';
import LoginView from './components/LoginView.vue';
import TopBar from './components/TopBar.vue';
import RouteSidebar from './components/RouteSidebar.vue';
import RouteEditor from './components/RouteEditor.vue';
import LogsModal from './components/LogsModal.vue';
import ActiveUsersModal from './components/ActiveUsersModal.vue';
import Toast from './components/Toast.vue';
import { init, session } from './stores/mockoon';

onMounted(() => {
  void init();
});
</script>

<template>
  <LoginView v-if="!session.authenticated" />
  <div v-else id="app-view">
    <TopBar />
    <div class="layout">
      <RouteSidebar />
      <RouteEditor />
    </div>
  </div>
  <LogsModal v-if="session.authenticated" />
  <ActiveUsersModal v-if="session.authenticated" />
  <Toast />
</template>
