<script setup lang="ts">
import { computed, ref } from 'vue';
import { codeColor } from '../lib/api';
import type { MockRoute } from '../types';
import {
  draggingRouteUuid,
  moveRouteNextToRoute,
  selectRoute,
  selectedRouteUuid,
} from '../stores/mockoon';

const props = defineProps<{ route: MockRoute }>();
const dropPos = ref<'before' | 'after' | null>(null);

const method = computed(() => (props.route.method || 'get').toLowerCase());
const statusCode = computed(() => {
  const def = props.route.responses?.find((x) => x.default) || props.route.responses?.[0];
  return def?.statusCode || 200;
});
const active = computed(() => props.route.uuid === selectedRouteUuid.value);

function onDragStart(e: DragEvent): void {
  if (!e.dataTransfer) return;
  draggingRouteUuid.value = props.route.uuid;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', props.route.uuid);
}

function onDragEnd(): void {
  draggingRouteUuid.value = null;
  dropPos.value = null;
}

function onDragOver(e: DragEvent): void {
  if (!draggingRouteUuid.value || draggingRouteUuid.value === props.route.uuid) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
  dropPos.value = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
}

function onDragLeave(e: DragEvent): void {
  const el = e.currentTarget as HTMLElement;
  if (!el.contains(e.relatedTarget as Node | null)) dropPos.value = null;
}

function onDrop(e: DragEvent): void {
  const dragged = draggingRouteUuid.value;
  if (!dragged) return;
  e.preventDefault();
  e.stopPropagation();
  const pos = dropPos.value || 'after';
  draggingRouteUuid.value = null;
  dropPos.value = null;
  moveRouteNextToRoute(dragged, props.route.uuid, pos);
}
</script>

<template>
  <div
    class="route-item"
    :class="{
      active,
      dragging: draggingRouteUuid === route.uuid,
      'drop-before': dropPos === 'before',
      'drop-after': dropPos === 'after',
    }"
    role="button"
    tabindex="0"
    draggable="true"
    :aria-current="active ? 'true' : undefined"
    @click="selectRoute(route.uuid)"
    @keydown.enter.prevent="selectRoute(route.uuid)"
    @keydown.space.prevent="selectRoute(route.uuid)"
    @dragstart="onDragStart"
    @dragend="onDragEnd"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <span class="m-badge" :class="`m-${method}`">{{ method }}</span>
    <span class="r-path">/{{ route.endpoint }}</span>
    <span class="r-code" :style="{ color: codeColor(statusCode) }">{{ statusCode }}</span>
  </div>
</template>
