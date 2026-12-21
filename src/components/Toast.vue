<script setup lang="ts">
import { toastMsg } from '../stores/mockoon';
</script>

<template>
  <div id="toast" class="toast" :style="{ display: toastMsg ? 'block' : 'none' }">{{ toastMsg }}</div>
</template>
