<script setup lang="ts">
import { ref } from 'vue';
import { login } from '../stores/mockoon';

const username = ref('');
const password = ref('');
const showPassword = ref(false);
const error = ref('');
const loading = ref(false);

async function onSubmit(): Promise<void> {
  error.value = '';
  loading.value = true;
  try {
    const err = await login(username.value, password.value);
    if (err) error.value = err;
  } catch {
    error.value = 'Login gagal';
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div id="login-view" class="login-wrap" style="display: flex">
    <form id="login-form" class="login-card" @submit.prevent="onSubmit">
      <h1>Mockoon Web UI</h1>
      <p>Private Mock API Manager — <code>mock.idebox.my.id</code></p>
      <div id="login-err" class="err">{{ error }}</div>
      <div class="field">
        <label>Username</label>
        <input id="u-inp" v-model="username" class="inp" autocomplete="username" required />
      </div>
      <div class="field">
        <label for="p-inp">Password</label>
        <div class="pw-wrap">
          <input
            id="p-inp"
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            class="inp pw-inp"
            autocomplete="current-password"
            required
          />
          <button
            type="button"
            class="pw-toggle"
            :aria-label="showPassword ? 'Sembunyikan password' : 'Tampilkan password'"
            :title="showPassword ? 'Sembunyikan password' : 'Tampilkan password'"
            :aria-pressed="showPassword"
            @click="showPassword = !showPassword"
          >
            <svg v-if="!showPassword" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            <svg v-else width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
              <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
              <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
              <line x1="2" x2="22" y1="2" y2="22" />
            </svg>
          </button>
        </div>
      </div>
      <button type="submit" class="btn btn-primary" style="width: 100%" :disabled="loading">Masuk</button>
    </form>
  </div>
</template>
