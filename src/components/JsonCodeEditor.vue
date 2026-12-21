<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { escapeHtml, highlightJson, looksLikeJson, tryParseJson } from '../lib/jsonHighlight';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    placeholder?: string;
    height?: string;
    filename?: string;
  }>(),
  {
    placeholder: '',
    height: '480px',
    filename: 'response.json',
  }
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
}>();

const isFullscreen = ref(false);
const editorHeight = computed(() => (isFullscreen.value ? '100vh' : props.height));

function onKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape' && isFullscreen.value) isFullscreen.value = false;
}

onMounted(() => window.addEventListener('keydown', onKeydown));
onUnmounted(() => window.removeEventListener('keydown', onKeydown));

const textareaRef = ref<HTMLTextAreaElement | null>(null);
const preRef = ref<HTMLPreElement | null>(null);
const gutterRef = ref<HTMLDivElement | null>(null);

const isJsonMode = computed(() => looksLikeJson(props.modelValue));
const parsed = computed(() => tryParseJson(props.modelValue));
const lineCount = computed(() => (props.modelValue ? props.modelValue.split('\n').length : 1));

const highlightedHtml = computed(() => {
  if (!props.modelValue) return '';
  return isJsonMode.value ? highlightJson(props.modelValue) : escapeHtml(props.modelValue);
});

const status = computed<{ label: string; cls: string }>(() => {
  if (!props.modelValue.trim()) return { label: 'JSON', cls: 'neutral' };
  if (!isJsonMode.value) return { label: 'TEXT', cls: 'neutral' };
  return parsed.value.valid
    ? { label: '✓ Valid JSON', cls: 'valid' }
    : { label: '✕ Invalid JSON', cls: 'invalid' };
});

function onInput(e: Event): void {
  emit('update:modelValue', (e.target as HTMLTextAreaElement).value);
}

function syncScroll(): void {
  const ta = textareaRef.value;
  if (!ta) return;
  if (preRef.value) {
    preRef.value.scrollTop = ta.scrollTop;
    preRef.value.scrollLeft = ta.scrollLeft;
  }
  if (gutterRef.value) gutterRef.value.scrollTop = ta.scrollTop;
}

function onTab(e: KeyboardEvent): void {
  const ta = e.target as HTMLTextAreaElement;
  const start = ta.selectionStart;
  const end = ta.selectionEnd;
  const val = props.modelValue || '';
  const next = val.slice(0, start) + '  ' + val.slice(end);
  emit('update:modelValue', next);
  requestAnimationFrame(() => {
    ta.selectionStart = ta.selectionEnd = start + 2;
  });
}

function formatJson(): void {
  if (!parsed.value.valid) return;
  emit('update:modelValue', JSON.stringify(parsed.value.data, null, 2));
  requestAnimationFrame(syncScroll);
}
</script>

<template>
  <div class="vscode-editor" :class="{ fullscreen: isFullscreen }" :style="{ height: editorHeight }">
    <div class="vscode-tabbar">
      <span class="vscode-dots" aria-hidden="true">
        <i class="dot dot-red"></i>
        <i class="dot dot-yellow"></i>
        <i class="dot dot-green"></i>
      </span>
      <span class="vscode-file">
        <span class="vscode-file-icon">{{ isJsonMode ? '{}' : '≡' }}</span>
        {{ filename }}
      </span>
      <span class="vscode-spacer"></span>
      <span class="json-status-pill" :class="status.cls">{{ status.label }}</span>
      <span class="vscode-meta">{{ lineCount }} lines</span>
      <button
        type="button"
        class="vscode-format-btn"
        :title="isFullscreen ? 'Keluar fullscreen (Esc)' : 'Fullscreen editor'"
        @click="isFullscreen = !isFullscreen"
      >
        {{ isFullscreen ? 'Exit Fullscreen' : 'Fullscreen' }}
      </button>
      <button
        v-if="isJsonMode && parsed.valid"
        type="button"
        class="vscode-format-btn"
        title="Rapikan JSON (2 spasi)"
        @click="formatJson"
      >
        Format
      </button>
    </div>
    <div class="vscode-editor-body">
      <div ref="gutterRef" class="vscode-gutter" aria-hidden="true">
        <div v-for="n in lineCount" :key="n" class="vscode-gutter-ln">{{ n }}</div>
      </div>
      <div class="vscode-stage">
        <pre ref="preRef" class="vscode-highlight" aria-hidden="true" v-html="highlightedHtml + '\n'"></pre>
        <textarea
          id="ed-body"
          ref="textareaRef"
          class="vscode-textarea"
          :value="modelValue"
          :placeholder="placeholder"
          spellcheck="false"
          autocomplete="off"
          autocorrect="off"
          autocapitalize="off"
          @input="onInput"
          @scroll="syncScroll"
          @keydown.tab.prevent="onTab"
        ></textarea>
      </div>
    </div>
  </div>
</template>

<style scoped>
.vscode-editor {
  display: flex;
  flex-direction: column;
  width: 100%;
  background: #1e1e1e;
  border: 1px solid #2d2d2d;
  border-radius: 8px;
  overflow: hidden;
  font-family: var(--mono);
}

.vscode-editor.fullscreen {
  position: fixed;
  inset: 0;
  z-index: 1000;
  border: 0;
  border-radius: 0;
}

.vscode-tabbar {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  padding: 0.42rem 0.7rem;
  background: #252526;
  border-bottom: 1px solid #2d2d2d;
  font-family: var(--sans);
  flex-shrink: 0;
}

.vscode-dots {
  display: inline-flex;
  gap: 0.32rem;
  flex-shrink: 0;
}

.dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  display: inline-block;
}
.dot-red { background: #ff5f56; }
.dot-yellow { background: #ffbd2e; }
.dot-green { background: #27c93f; }

.vscode-file {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.74rem;
  font-weight: 600;
  color: #cccccc;
  white-space: nowrap;
}

.vscode-file-icon {
  font-family: var(--mono);
  font-size: 0.68rem;
  color: #4fc1ff;
  background: rgba(79, 193, 255, 0.12);
  border-radius: 4px;
  padding: 0.05rem 0.25rem;
}

.vscode-spacer { flex: 1; }

.vscode-meta {
  font-size: 0.68rem;
  color: #858585;
  white-space: nowrap;
}

.json-status-pill {
  font-size: 0.68rem;
  font-weight: 700;
  border-radius: 999px;
  padding: 0.08rem 0.45rem;
  white-space: nowrap;
}
.json-status-pill.neutral { color: #9cdcfe; background: rgba(156, 220, 254, 0.12); border: 1px solid rgba(156, 220, 254, 0.3); }
.json-status-pill.valid { color: #4ec9b0; background: rgba(78, 201, 176, 0.14); border: 1px solid rgba(78, 201, 176, 0.35); }
.json-status-pill.invalid { color: #f48771; background: rgba(244, 135, 113, 0.14); border: 1px solid rgba(244, 135, 113, 0.35); }

.vscode-format-btn {
  padding: 0.12rem 0.5rem;
  border-radius: 5px;
  border: 1px solid #3c3c3c;
  background: #2d2d2d;
  color: #9cdcfe;
  font-family: var(--sans);
  font-size: 0.7rem;
  font-weight: 600;
}
.vscode-format-btn:hover { border-color: #4fc1ff; color: #4fc1ff; }

.vscode-editor-body {
  position: relative;
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.vscode-gutter {
  flex-shrink: 0;
  min-width: 3rem;
  padding: 0.7rem 0.55rem 0.7rem 0.4rem;
  background: #252526;
  border-right: 1px solid #2d2d2d;
  text-align: right;
  color: #6e7681;
  font-size: 0.74rem;
  line-height: 1.73;
  user-select: none;
  overflow: hidden;
}

.vscode-gutter-ln {
  height: 1.73em;
}

.vscode-stage {
  position: relative;
  flex: 1;
  min-width: 0;
  overflow: hidden;
}

.vscode-highlight,
.vscode-textarea {
  position: absolute;
  inset: 0;
  margin: 0;
  padding: 0.7rem 0.9rem;
  font-family: var(--mono);
  font-size: 0.8rem;
  line-height: 1.6;
  tab-size: 2;
  white-space: pre;
  overflow: auto;
  border: 0;
  box-sizing: border-box;
}

.vscode-highlight {
  pointer-events: none;
  overflow: hidden;
  color: #d4d4d4;
  background: transparent;
}

.vscode-textarea {
  width: 100%;
  height: 100%;
  background: transparent;
  color: transparent;
  -webkit-text-fill-color: transparent;
  caret-color: #aeafad;
  resize: none;
  outline: none;
}

.vscode-textarea::placeholder {
  color: #6e7681;
  -webkit-text-fill-color: #6e7681;
  opacity: 0.85;
}

.vscode-textarea::selection {
  background: rgba(38, 79, 120, 0.85);
  -webkit-text-fill-color: transparent;
}
</style>
