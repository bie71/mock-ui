<script setup lang="ts">
import { computed } from 'vue';
import { escapeHtml, highlightJson, looksLikeJson } from '../lib/jsonHighlight';

const props = withDefaults(
  defineProps<{
    value: string;
    filename?: string;
    badge?: string;
    highlight?: 'auto' | 'always' | 'off';
    placeholder?: string;
    maxHeight?: string;
  }>(),
  {
    filename: 'output.json',
    badge: '',
    highlight: 'auto',
    placeholder: '(kosong)',
    maxHeight: '320px',
  }
);

const content = computed(() => props.value || '');

const isJsonMode = computed(() => {
  if (props.highlight === 'off') return false;
  if (props.highlight === 'always') return true;
  return looksLikeJson(content.value);
});

const renderedLines = computed<string[]>(() => {
  if (!content.value) return [];
  const lines = content.value.split('\n');
  if (isJsonMode.value) return lines.map((line) => highlightJson(line));
  return lines.map((line) => escapeHtml(line));
});

const lineCount = computed(() => (content.value ? content.value.split('\n').length : 0));
</script>

<template>
  <div class="vscode-view">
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
      <span v-if="badge" class="vscode-badge">{{ badge }}</span>
      <span v-if="content" class="vscode-meta">{{ lineCount }} lines</span>
    </div>
    <div class="vscode-scroll" :style="{ maxHeight }">
      <div v-if="!content" class="vscode-empty">{{ placeholder }}</div>
      <div v-else class="vscode-lines">
        <div v-for="(lineHtml, idx) in renderedLines" :key="idx" class="vscode-line">
          <span class="vscode-ln" aria-hidden="true">{{ idx + 1 }}</span>
          <span class="vscode-code" v-html="lineHtml || '&nbsp;'"></span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.vscode-view {
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: #1e1e1e;
  border: 1px solid #2d2d2d;
  border-radius: 8px;
  overflow: hidden;
  font-family: var(--mono);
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
  overflow: hidden;
  text-overflow: ellipsis;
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

.vscode-badge {
  font-size: 0.68rem;
  font-weight: 700;
  color: #4ec9b0;
  background: rgba(78, 201, 176, 0.14);
  border: 1px solid rgba(78, 201, 176, 0.35);
  border-radius: 999px;
  padding: 0.08rem 0.45rem;
  white-space: nowrap;
}

.vscode-meta {
  font-size: 0.68rem;
  color: #858585;
  white-space: nowrap;
}

.vscode-scroll {
  overflow: auto;
  min-height: 0;
}

.vscode-empty {
  padding: 0.85rem 1rem;
  font-size: 0.78rem;
  color: #6e7681;
  font-family: var(--mono);
}

.vscode-lines {
  padding: 0.45rem 0;
  font-size: 0.8rem;
  line-height: 1.6;
}

.vscode-line {
  display: flex;
  align-items: flex-start;
  min-height: 1.6em;
}
.vscode-line:hover { background: rgba(255, 255, 255, 0.045); }

.vscode-ln {
  flex-shrink: 0;
  min-width: 3rem;
  padding: 0 0.7rem 0 0.45rem;
  text-align: right;
  color: #6e7681;
  font-size: 0.74rem;
  line-height: 1.73;
  border-right: 1px solid #2d2d2d;
  margin-right: 0.8rem;
  user-select: none;
}

.vscode-code {
  flex: 1;
  min-width: 0;
  white-space: pre;
  color: #d4d4d4;
  padding-right: 1rem;
}
</style>
