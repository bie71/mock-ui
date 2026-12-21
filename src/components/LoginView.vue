<script setup lang="ts">
import { ref } from 'vue';
import { login } from '../stores/mockoon';

const username = ref('');
const password = ref('');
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
        <label>Password</label>
        <input id="p-inp" v-model="password" type="password" class="inp" autocomplete="current-password" required />
      </div>
      <button type="submit" class="btn btn-primary" style="width: 100%" :disabled="loading">Masuk</button>
    </form>
  </div>
</template>
