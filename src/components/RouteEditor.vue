<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { HTTP_CODES, codeColor } from '../lib/api';
import JsonCodeEditor from './JsonCodeEditor.vue';
import JsonCodeView from './JsonCodeView.vue';
import type { MockRule } from '../types';
import {
  addResponse,
  config,
  deleteRoute,
  deleteSelectedResponse,
  ensureResponses,
  markDirty,
  moveRouteToFolder,
  selectedFolderUuid,
  selectedRespIdx,
  selectedResponse,
  selectedRoute,
  selectedRouteUuid,
  setDefaultResponse,
  toast,
} from '../stores/mockoon';

const customMode = ref(false);
const customStatusInput = ref<HTMLInputElement | null>(null);
const headersText = ref('');

const showTest = ref(false);
const testStatus = ref('');
const testStatusColor = ref('#94a3b8');
const testReqText = ref('');
const testBody = ref('');
const testRespHeaders = ref('');
const testQuery = ref('');
const testPathParams = ref<Record<string, string>>({});

const RULE_TARGETS = [
  { value: 'query', label: 'Query param' },
  { value: 'params', label: 'Path param' },
  { value: 'header', label: 'Header' },
  { value: 'cookie', label: 'Cookie' },
  { value: 'body', label: 'Body (JSON path)' },
  { value: 'path', label: 'Request path' },
  { value: 'method', label: 'Request method' },
  { value: 'request_number', label: 'Request number' },
];

const RULE_OPERATORS = [
  { value: 'equals', label: 'equals (=)' },
  { value: 'regex', label: 'regex' },
  { value: 'regex_i', label: 'regex (case-insensitive)' },
  { value: 'array_includes', label: 'array includes' },
  { value: 'null', label: 'null / tidak ada' },
  { value: 'empty_array', label: 'array kosong' },
  { value: 'valid_json_schema', label: 'valid JSON schema' },
];

const route = selectedRoute;
const resp = selectedResponse;

const isStandardCode = computed(() => HTTP_CODES.some(([c]) => c === Number(resp.value?.statusCode)));

const statusSelectValue = computed<string>({
  get: () => {
    const code = Number(resp.value?.statusCode);
    return isStandardCode.value && !customMode.value ? String(code) : 'custom';
  },
  set: (value: string) => {
    if (!resp.value) return;
    if (value === 'custom') {
      customMode.value = true;
      nextTick(() => customStatusInput.value?.focus());
    } else {
      customMode.value = false;
      resp.value.statusCode = Number(value);
      markDirty();
    }
  },
});

const showCustomStatus = computed(() => !isStandardCode.value || customMode.value);

const pathParamNames = computed<string[]>(() => {
  const endpoint = route.value?.endpoint || '';
  const names = Array.from(endpoint.matchAll(/:([A-Za-z0-9_-]+)/g)).map((m) => m[1]);
  return Array.from(new Set(names));
});

function syncHeadersFromResp(): void {
  headersText.value = (resp.value?.headers || []).map((h) => `${h.key}: ${h.value}`).join('\n');
}

function resetTransient(): void {
  customMode.value = false;
  showTest.value = false;
  testStatus.value = '';
  testReqText.value = '';
  testBody.value = '';
  testRespHeaders.value = '';
  syncHeadersFromResp();
}

watch(
  () => [selectedRouteUuid.value, selectedRespIdx.value, resp.value?.uuid] as const,
  () => {
    if (route.value) ensureResponses(route.value);
    if (resp.value) {
      if (!Array.isArray(resp.value.rules)) resp.value.rules = [];
      if (!resp.value.rulesOperator) resp.value.rulesOperator = 'OR';
    }
    resetTransient();
  },
  { immediate: true }
);

watch(
  () => route.value?.uuid,
  () => {
    if (route.value) ensureResponses(route.value);
    testQuery.value = '';
    testPathParams.value = {};
  }
);

function onMethodChange(e: Event): void {
  if (!route.value) return;
  route.value.method = (e.target as HTMLSelectElement).value;
  markDirty();
}

function onEndpointInput(e: Event): void {
  if (!route.value) return;
  const target = e.target as HTMLInputElement;
  route.value.endpoint = target.value.replace(/^\/+/, '');
  markDirty();
}

function onFolderChange(e: Event): void {
  if (!route.value) return;
  moveRouteToFolder(route.value.uuid, (e.target as HTMLSelectElement).value);
}

function onDocumentationInput(e: Event): void {
  if (!route.value) return;
  route.value.documentation = (e.target as HTMLInputElement).value;
  markDirty();
}

function onStatusCustomInput(e: Event): void {
  if (!resp.value) return;
  const val = Number((e.target as HTMLInputElement).value);
  resp.value.statusCode = val || 200;
  markDirty();
}

function onLatencyInput(e: Event): void {
  if (!resp.value) return;
  resp.value.latency = Number((e.target as HTMLInputElement).value) || 0;
  markDirty();
}

function onLabelInput(e: Event): void {
  if (!resp.value) return;
  resp.value.label = (e.target as HTMLInputElement).value;
  markDirty();
}

function onBodyUpdate(value: string): void {
  if (!resp.value) return;
  resp.value.body = value;
  markDirty();
}

function onHeadersInput(e: Event): void {
  if (!resp.value) return;
  const text = (e.target as HTMLTextAreaElement).value;
  headersText.value = text;
  resp.value.headers = text
    .split(/\r?\n/)
    .filter((l) => l.includes(':'))
    .map((l) => {
      const i = l.indexOf(':');
      return { key: l.slice(0, i).trim(), value: l.slice(i + 1).trim() };
    });
  markDirty();
}

function beautify(): void {
  if (!resp.value) return;
  try {
    resp.value.body = JSON.stringify(JSON.parse(resp.value.body), null, 2);
    markDirty();
    toast('JSON dirapikan!');
  } catch {
    toast('Body bukan JSON valid.');
  }
}

function onSelectResp(idx: number): void {
  selectedRespIdx.value = idx;
}

function onSetDefault(): void {
  setDefaultResponse();
  toast(`Response ${resp.value?.statusCode} dijadikan ★ Default! Klik Save & Reload untuk menerapkan.`);
}

function onResponseModeChange(e: Event): void {
  if (!route.value) return;
  route.value.responseMode = (e.target as HTMLSelectElement).value || null;
  markDirty();
}

function addRule(): void {
  if (!resp.value) return;
  if (!Array.isArray(resp.value.rules)) resp.value.rules = [];
  if (!resp.value.rulesOperator) resp.value.rulesOperator = 'OR';
  resp.value.rules.push({
    target: 'query',
    modifier: '',
    value: '',
    invert: false,
    operator: 'equals',
  });
  markDirty();
}

function removeRule(idx: number): void {
  if (!resp.value?.rules) return;
  resp.value.rules.splice(idx, 1);
  markDirty();
}

function onRuleTargetChange(rule: MockRule): void {
  if (ruleModifierDisabled(rule.target)) rule.modifier = '';
  markDirty();
}

function ruleModifierDisabled(target: string): boolean {
  return ['path', 'method', 'request_number'].includes(target);
}

function ruleNeedsValue(operator: string): boolean {
  return operator !== 'null' && operator !== 'empty_array';
}

function ruleModifierPlaceholder(target: string): string {
  switch (target) {
    case 'query':
      return 'nama query, cth: status';
    case 'params':
      return 'nama path param, cth: id';
    case 'header':
      return 'nama header, cth: X-User-Id';
    case 'cookie':
      return 'nama cookie';
    case 'body':
      return 'path JSON, cth: user.id (kosong = seluruh body)';
    default:
      return 'tidak perlu diisi';
  }
}

function ruleValuePlaceholder(operator: string): string {
  switch (operator) {
    case 'regex':
    case 'regex_i':
      return 'pola regex, cth: ^6281.*';
    case 'array_includes':
      return 'nilai yang dicari di array';
    case 'valid_json_schema':
      return 'nama data bucket';
    default:
      return 'nilai yang diharapkan';
  }
}

function resolvedEndpoint(): string {
  if (!route.value) return '';
  let endpoint = route.value.endpoint.replace(/^\/+/, '');
  for (const name of pathParamNames.value) {
    const val = (testPathParams.value[name] || '').trim();
    if (!val) continue;
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    endpoint = endpoint.replace(new RegExp(':' + escaped + '(?=/|$)'), encodeURIComponent(val));
  }
  return endpoint;
}

function onDeleteResponse(): void {
  deleteSelectedResponse();
}

function onDeleteRoute(): void {
  if (!route.value) return;
  if (!window.confirm(`Hapus route /${route.value.endpoint}?`)) return;
  deleteRoute(route.value.uuid);
}

async function testLive(): Promise<void> {
  if (!route.value) return;
  showTest.value = true;
  testStatus.value = 'Mengirim...';
  testStatusColor.value = '#94a3b8';
  testReqText.value = '';
  testBody.value = '';
  testRespHeaders.value = '';

  const method = route.value.method.toUpperCase();
  const endpoint = resolvedEndpoint();
  const query = testQuery.value.trim().replace(/^\?/, '');
  const base = import.meta.env.DEV ? '/_mock/' : '/';
  const url = base + endpoint + (query ? `?${query}` : '');
  const reqTarget = `/${endpoint}${query ? `?${query}` : ''}`;

  testReqText.value = `${method} ${reqTarget} HTTP/1.1\nHost: ${window.location.host}\nAccept: */*`;

  const t0 = performance.now();
  try {
    const res = await fetch(url, { method });
    const txt = await res.text();
    const ms = Math.round(performance.now() - t0);
    testStatus.value = `${res.status} ${res.statusText} (${ms}ms)`;
    testStatusColor.value = codeColor(res.status);
    testRespHeaders.value = Array.from(res.headers.entries())
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n');
    try {
      testBody.value = JSON.stringify(JSON.parse(txt), null, 2);
    } catch {
      testBody.value = txt;
    }
  } catch (err) {
    testStatus.value = 'Error';
    testBody.value = err instanceof Error ? err.message : String(err);
  }
}
</script>

<template>
  <main id="editor-pane" class="editor">
    <p v-if="!route || !resp" style="color: var(--muted)">Pilih route di sebelah kiri untuk mengedit.</p>
    <template v-else>
      <div class="card">
        <div class="row" style="margin-bottom: 0.75rem">
          <select
            id="ed-method"
            class="sel mono"
            style="width: 110px; font-weight: 700"
            :value="route.method"
            @change="onMethodChange"
          >
            <option v-for="m in ['get', 'post', 'put', 'patch', 'delete', 'head', 'options']" :key="m" :value="m">
              {{ m.toUpperCase() }}
            </option>
          </select>
          <input
            id="ed-endpoint"
            class="inp mono"
            style="flex: 1; min-width: 240px"
            :value="route.endpoint"
            placeholder="api/v1/resource"
            @input="onEndpointInput"
          />
          <button id="ed-test" class="btn btn-emerald" @click="testLive">Test Live</button>
          <button id="ed-del" class="btn btn-danger" @click="onDeleteRoute">Hapus Route</button>
        </div>
        <div class="row">
          <label style="font-size: 0.8rem; color: var(--muted); display: flex; align-items: center; gap: 0.45rem">
            Folder:
            <select id="ed-folder" class="sel" style="width: 210px" :value="selectedFolderUuid" @change="onFolderChange">
              <option value="">(Root / Tanpa Folder)</option>
              <option v-for="f in config?.folders || []" :key="f.uuid" :value="f.uuid">📁 {{ f.name }}</option>
            </select>
          </label>
          <input
            id="ed-doc"
            class="inp"
            style="flex: 1; min-width: 200px"
            :value="route.documentation || ''"
            placeholder="Catatan / dokumentasi route (opsional)..."
            @input="onDocumentationInput"
          />
        </div>
      </div>

      <div class="card">
        <div class="row" style="margin-bottom: 0.65rem; justify-content: space-between">
          <div class="resp-tabs" style="margin-bottom: 0">
            <button
              v-for="(x, i) in route.responses"
              :key="x.uuid || i"
              class="resp-tab"
              :class="{ active: i === selectedRespIdx }"
              @click="onSelectResp(i)"
            >
              <span :style="{ color: codeColor(x.statusCode) }">{{ x.statusCode }}</span>
              <span v-if="x.rules?.length" title="Response ini punya rule" style="color: var(--amber)">⚡</span>
              {{ x.label ? '· ' + x.label : '' }}{{ x.default ? ' ★' : '' }}
            </button>
            <button id="ed-add-resp" class="resp-tab" style="color: var(--emerald)" @click="addResponse">+ Response</button>
          </div>
          <div class="row" style="gap: 0.45rem">
            <span v-if="resp.default" class="pill">★ Response Default Aktif</span>
            <button v-else id="ed-set-default" class="btn btn-emerald btn-xs" @click="onSetDefault">
              ★ Jadikan Default (Dipakai)
            </button>
            <select
              id="ed-respmode"
              class="sel"
              style="width: 195px; padding: 0.32rem 0.55rem; font-size: 0.78rem"
              title="Mode pemilihan response"
              :value="route.responseMode || ''"
              @change="onResponseModeChange"
            >
              <option value="">Mode: Rules → ★ Default</option>
              <option value="DISABLE_RULES">Mode: Paksa ★ Default (Abaikan Rules)</option>
              <option value="SEQUENTIAL">Mode: Sequential (Bergantian)</option>
              <option value="RANDOM">Mode: Random (Acak)</option>
            </select>
          </div>
        </div>

        <div class="row" style="margin-bottom: 0.85rem">
          <label style="font-size: 0.8rem; color: var(--muted); display: flex; align-items: center; gap: 0.4rem">
            HTTP Status:
            <select
              id="ed-status-sel"
              v-model="statusSelectValue"
              class="sel mono"
              style="width: 220px; font-weight: 700"
              :style="{ color: codeColor(resp.statusCode) }"
            >
              <option v-for="[c, lbl] in HTTP_CODES" :key="c" :value="String(c)">{{ lbl }}</option>
              <option value="custom">Custom Code...</option>
            </select>
          </label>
          <input
            v-if="showCustomStatus"
            id="ed-status-custom"
            ref="customStatusInput"
            type="number"
            class="inp mono"
            style="width: 88px"
            :value="resp.statusCode"
            placeholder="418"
            @input="onStatusCustomInput"
          />
          <label style="font-size: 0.8rem; color: var(--muted); display: flex; align-items: center; gap: 0.4rem">
            Latency (ms):
            <input
              id="ed-latency"
              type="number"
              class="inp mono"
              style="width: 90px"
              :value="resp.latency || 0"
              @input="onLatencyInput"
            />
          </label>
          <input
            id="ed-label"
            class="inp"
            style="flex: 1; min-width: 150px"
            :value="resp.label || ''"
            placeholder="Label response..."
            @input="onLabelInput"
          />
          <button id="ed-beautify" class="btn" @click="beautify">Beautify JSON</button>
          <button v-if="route.responses.length > 1" id="ed-del-resp" class="btn btn-danger" @click="onDeleteResponse">
            Hapus
          </button>
        </div>

        <div class="field rules-field">
          <div class="rules-head">
            <label>Rules — kondisi request (opsional)</label>
            <button id="ed-add-rule" class="btn btn-xs" @click="addRule">+ Tambah Rule</button>
          </div>
          <div v-if="!(resp.rules && resp.rules.length)" class="rules-empty">
            Belum ada rule. Response ini dipakai jika tidak ada rule response lain yang cocok.
          </div>
          <template v-else>
            <div class="rules-toolbar">
              <span>Operator antar rule:</span>
              <select
                id="ed-rules-operator"
                v-model="resp.rulesOperator"
                class="sel"
                style="width: 82px; padding: 0.25rem 0.45rem; font-size: 0.75rem"
                @change="markDirty"
              >
                <option value="OR">OR</option>
                <option value="AND">AND</option>
              </select>
              <span class="rules-hint">Response dicek berurutan; response pertama yang cocok yang dipakai.</span>
            </div>
            <div v-for="(rule, idx) in resp.rules" :key="idx" class="rule-row">
              <select v-model="rule.target" class="sel rule-target" @change="onRuleTargetChange(rule)">
                <option v-for="t in RULE_TARGETS" :key="t.value" :value="t.value">{{ t.label }}</option>
              </select>
              <input
                v-model="rule.modifier"
                class="inp mono rule-modifier"
                :disabled="ruleModifierDisabled(rule.target)"
                :placeholder="ruleModifierPlaceholder(rule.target)"
                @input="markDirty"
              />
              <select v-model="rule.operator" class="sel rule-op" @change="markDirty">
                <option v-for="op in RULE_OPERATORS" :key="op.value" :value="op.value">{{ op.label }}</option>
              </select>
              <input
                v-if="ruleNeedsValue(rule.operator)"
                v-model="rule.value"
                class="inp mono rule-value"
                :placeholder="ruleValuePlaceholder(rule.operator)"
                @input="markDirty"
              />
              <label class="rule-invert" title="Invert hasil perbandingan">
                <input v-model="rule.invert" type="checkbox" @change="markDirty" /> !
              </label>
              <button class="btn btn-danger btn-xs rule-del" title="Hapus rule" @click="removeRule(idx)">✕</button>
            </div>
          </template>
        </div>

        <div class="field">
          <label>Response Headers (Key: Value per baris)</label>
          <textarea
            id="ed-headers"
            class="ta mono"
            style="min-height: 80px"
            spellcheck="false"
            placeholder="Content-Type: application/json"
            :value="headersText"
            @input="onHeadersInput"
          ></textarea>
        </div>

        <div class="field" style="margin-bottom: 0">
          <label>Response Body (JSON / Text)</label>
          <JsonCodeEditor
            :model-value="resp.body || ''"
            placeholder="Tulis response body di sini (JSON / text)..."
            @update:model-value="onBodyUpdate"
          />
        </div>
      </div>

      <div v-if="showTest" id="test-result-card" class="card" style="display: block">
        <div class="row" style="justify-content: space-between; margin-bottom: 0.65rem">
          <strong>Live Test Result</strong>
          <span id="test-status" class="mono" style="font-size: 0.82rem; font-weight: 700" :style="{ color: testStatusColor }">
            {{ testStatus }}
          </span>
        </div>
        <div class="test-request-bar">
          <label v-for="p in pathParamNames" :key="p" class="test-field">
            <span>Path :{{ p }}</span>
            <input
              v-model="testPathParams[p]"
              class="inp mono"
              style="width: 150px"
              placeholder="nilai param"
              @keyup.enter="testLive"
            />
          </label>
          <label class="test-field" style="flex: 1; min-width: 200px">
            <span>Query string</span>
            <input
              v-model="testQuery"
              class="inp mono"
              placeholder="key=value&key2=value2"
              @keyup.enter="testLive"
            />
          </label>
          <button class="btn btn-emerald btn-xs" style="height: 32px" @click="testLive">Kirim Ulang</button>
        </div>
        <div class="test-grid">
          <JsonCodeView
            filename="request.http"
            :value="testReqText"
            highlight="off"
            placeholder="Belum ada request..."
            max-height="240px"
          />
          <div class="test-resp">
            <details v-if="testRespHeaders" class="test-headers">
              <summary>Response Headers</summary>
              <pre>{{ testRespHeaders }}</pre>
            </details>
            <JsonCodeView
              filename="response.json"
              :value="testBody"
              placeholder="Belum ada response..."
              max-height="240px"
            />
          </div>
        </div>
      </div>
    </template>
  </main>
</template>
