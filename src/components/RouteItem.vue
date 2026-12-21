<script setup lang="ts">
import { computed } from 'vue';
import { codeColor } from '../lib/api';
import type { MockRoute } from '../types';
import { selectRoute, selectedRouteUuid } from '../stores/mockoon';

const props = defineProps<{ route: MockRoute }>();

const method = computed(() => (props.route.method || 'get').toLowerCase());
const statusCode = computed(() => {
  const def = props.route.responses?.find((x) => x.default) || props.route.responses?.[0];
  return def?.statusCode || 200;
});
const active = computed(() => props.route.uuid === selectedRouteUuid.value);
</script>

<template>
  <button class="route-item" :class="{ active }" @click="selectRoute(route.uuid)">
    <span class="m-badge" :class="`m-${method}`">{{ method }}</span>
    <span class="r-path">/{{ route.endpoint }}</span>
    <span class="r-code" :style="{ color: codeColor(statusCode) }">{{ statusCode }}</span>
  </button>
</template>
