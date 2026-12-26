<!--
  SPDX-FileCopyrightText: 2026 ESP-KVM contributors
  SPDX-License-Identifier: Apache-2.0
-->
<script setup lang="ts">
import { ref } from "vue";
import { t } from "../i18n";
import { loadOidcPreview, type OidcPreview } from "../state/oidc";

const result = ref<OidcPreview | null>(null);
const failed = ref(location.hash === "#oidc-test-error");
if (!failed.value) {
  void loadOidcPreview()
    .then((data) => { result.value = data; })
    .catch(() => { failed.value = true; });
}
</script>

<template>
  <main class="login">
    <section class="login-card oidc-result" role="status">
      <h1>{{ t("Test sign-in") }}</h1>
      <p v-if="failed" class="login-error">
        {{ t("The test failed or expired. Check the client settings and try again.") }}
      </p>
      <template v-else-if="result">
        <strong v-if="result.role === 'owner'">{{ t("Owner access") }}</strong>
        <strong v-else-if="result.role === 'viewer'">{{ t("View-only access") }}</strong>
        <strong v-else class="login-error">{{ t("None of your groups has access to this device.") }}</strong>
        <span v-if="result.username">{{ result.username }}</span>
        <span class="login-hint">{{ t("Subject") }}</span>
        <code>{{ result.subject }}</code>
        <span class="login-hint">{{ t("Groups") }}</span>
        <span>{{ result.groups.join(", ") || t("None") }}</span>
      </template>
      <p v-else class="login-hint">{{ t("Working...") }}</p>
      <p v-if="result || failed" class="login-hint">
        {{ t("You can close this tab. Your settings and session are unchanged.") }}
      </p>
    </section>
  </main>
</template>

<style scoped>
.oidc-result {
  overflow-wrap: anywhere;
  max-height: 90vh;
  overflow: auto;
  font-size: var(--text-sm);
}
</style>
