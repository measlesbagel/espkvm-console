<!--
  SPDX-FileCopyrightText: 2026 ESP-KVM contributors
  SPDX-License-Identifier: Apache-2.0
-->
<script setup lang="ts">
import { computed, ref } from "vue";
import { t } from "../i18n";
import { noteSignedOut, type Capability } from "../state/device";
import { callbackPath, loadOidc, mcpResourcePath, saveOidc, startOidc, type OidcConfig } from "../state/oidc";
import { toast } from "../state/toasts";

const props = defineProps<{ cap: Capability; oidcSession: boolean }>();

function defaults(): OidcConfig {
  return {
    enabled: false,
    mcp: false,
    label: "Pocket ID",
    issuer: "",
    clientId: "",
    origin: location.origin,
    ownerGroup: "",
    viewerGroup: "",
  };
}

const draft = ref(defaults());
const saved = ref<OidcConfig | null>(null);
const loaded = ref(false);
const busy = ref(false);
const current = ref("");
const clockReady = ref(false);
const error = ref("");
const sameOrigin = computed(() => draft.value.origin === location.origin);
const valid = computed(() => {
  const d = draft.value;
  return d.label && d.clientId && d.issuer.startsWith("https://") && d.origin.startsWith("https://")
    && d.ownerGroup !== d.viewerGroup && (!d.mcp || d.clientId !== d.origin + mcpResourcePath);
});

async function load() {
  error.value = "";
  try {
    const data = await loadOidc();
    clockReady.value = data.clockReady;
    saved.value = data.config;
    if (data.config) draft.value = { ...defaults(), ...data.config };
    loaded.value = true;
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  }
}
if (props.cap.available) void load();

async function test() {
  /* Keep the unsaved form in this tab. Disconnect the opener before the
     provider loads so it never gets a reference to the owner's console. */
  const tab = window.open("about:blank", "_blank");
  if (!tab) {
    error.value = t("Allow pop-ups for this console to test sign-in.");
    return;
  }
  tab.opener = null;
  busy.value = true;
  error.value = "";
  try {
    tab.location.replace(await startOidc({ ...draft.value }));
    clockReady.value = true;
  } catch (err) {
    tab.close();
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    busy.value = false;
  }
}

async function save(clear: boolean) {
  if (clear && !confirm(t("Remove the sign-in provider and end all single sign-on sessions?"))) return;
  busy.value = true;
  error.value = "";
  const config = clear ? null : { ...draft.value };
  try {
    await saveOidc(config, current.value);
    saved.value = config;
    if (clear) draft.value = defaults();
    toast.info(clear ? t("Sign-in provider removed.") : t("Sign-in settings saved."));
    if (props.oidcSession) noteSignedOut();
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
  } finally {
    current.value = "";
    busy.value = false;
  }
}
</script>

<template>
  <details class="firmware fold">
    <summary>
      <h3>{{ t("Single sign-on (OpenID Connect)") }}</h3>
      <span class="fold-status">{{ (loaded ? (saved?.enabled || saved?.mcp) : cap.active) ? t("On") : t("Off") }}</span>
    </summary>
    <div v-if="!cap.available" class="fold-body">
      <p class="setting-note">{{ cap.reason ? t(cap.reason) : t("OpenID Connect requires HTTPS") }}</p>
      <button type="button" class="btn btn-sm" disabled>{{ t("Test sign-in") }}</button>
    </div>
    <form v-else-if="loaded" class="fold-body" @submit.prevent="save(false)">
      <p class="setting-note">
        {{ t("Register a public client with PKCE (S256) and RS256. Use this exact callback URL.") }}
      </p>
      <code class="setting-note mono token-shown">{{ draft.origin }}{{ callbackPath }}</code>
      <label class="field">
        <span>{{ t("Console address") }}</span>
        <input v-model.trim="draft.origin" type="url" maxlength="104" autocomplete="off" required />
      </label>
      <p v-if="!sameOrigin" class="setting-note">
        {{ t("Open the console at this address to test or use single sign-on.") }}
      </p>
      <label class="field">
        <span>{{ t("Provider name") }}</span>
        <input v-model.trim="draft.label" maxlength="48" autocomplete="off" required />
      </label>
      <label class="field">
        <span>{{ t("Issuer URL") }}</span>
        <input v-model.trim="draft.issuer" type="url" maxlength="192" placeholder="https://id.example.com" autocomplete="off" required />
      </label>
      <label class="field">
        <span>{{ t("Client ID") }}</span>
        <input v-model.trim="draft.clientId" maxlength="128" autocomplete="off" spellcheck="false" required />
      </label>
      <p class="setting-note">
        {{ t("Enter at least one exact group name. Owners can control the device. Viewers can only watch. Everyone else is denied.") }}
      </p>
      <label class="field">
        <span>{{ t("Owner group") }}</span>
        <input v-model.trim="draft.ownerGroup" maxlength="96" autocomplete="off" spellcheck="false" />
      </label>
      <label class="field">
        <span>{{ t("Viewer group") }}</span>
        <input v-model.trim="draft.viewerGroup" maxlength="96" autocomplete="off" spellcheck="false" />
      </label>
      <p v-if="draft.ownerGroup && draft.ownerGroup === draft.viewerGroup" class="setting-note">
        {{ t("Choose different groups for owners and viewers.") }}
      </p>
      <p v-if="!clockReady" class="setting-note">
        {{ t("Waiting for NTP. Enable time synchronization in System, then try again.") }}
      </p>
      <button type="button" class="btn btn-sm" :disabled="busy || !valid || !sameOrigin" @click="test">
        {{ t("Test sign-in") }}
      </button>
      <p class="setting-note">
        {{ t("Test in a new tab without saving or changing your session.") }}
      </p>
      <label class="oidc-enable">
        <input v-model="draft.enabled" type="checkbox" />
        {{ t("Offer single sign-on") }}
      </label>
      <label class="oidc-enable">
        <input v-model="draft.mcp" type="checkbox" />
        {{ t("Allow OAuth on MCP (/mcp)") }}
      </label>
      <template v-if="draft.mcp">
        <p class="setting-note">
          {{ t("Register this resource URL in your provider with scopes kvm:read, kvm:input and kvm:power. Agent REST API must also be on.") }}
        </p>
        <code class="setting-note mono token-shown">{{ draft.origin }}{{ mcpResourcePath }}</code>
      </template>
      <p class="setting-note">
        {{ t("Saving ends all single sign-on sessions. Local sign-in stays available.") }}
      </p>
      <label class="field">
        <span>{{ t("Local owner password") }}</span>
        <input v-model="current" type="password" autocomplete="current-password" required />
      </label>
      <div class="token-buttons">
        <button type="submit" class="btn btn-sm btn-primary" :disabled="busy || !valid || !current">
          {{ t("Save") }}
        </button>
        <button v-if="saved" type="button" class="btn btn-sm btn-danger" :disabled="busy || !current" @click="save(true)">
          {{ t("Remove") }}
        </button>
      </div>
    </form>
    <p v-if="error" role="alert" class="login-error">{{ error }}</p>
    <button v-if="error && !loaded" type="button" class="btn btn-sm" @click="load">{{ t("Retry") }}</button>
  </details>
</template>

<style scoped>
.oidc-enable {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-sm);
}
</style>
