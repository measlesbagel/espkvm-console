/*
 * SPDX-FileCopyrightText: 2026 ESP-KVM contributors
 * SPDX-License-Identifier: Apache-2.0
 */
import { CONSOLE_HEADER, noteSignedOut } from "./device";
import { t } from "../i18n";

export interface OidcConfig {
  enabled: boolean;
  mcp: boolean;
  label: string;
  issuer: string;
  clientId: string;
  origin: string;
  ownerGroup: string;
  viewerGroup: string;
}

export interface OidcPreview {
  username: string;
  subject: string;
  groups: string[];
  role: "owner" | "viewer" | "denied";
}

const path = "/api/v1/auth/oidc";
export const callbackPath = path + "/callback";
export const mcpResourcePath = "/mcp";

async function request<T>(suffix: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(path + suffix, {
    method,
    cache: "no-store",
    headers: body ? { ...CONSOLE_HEADER, "Content-Type": "application/json" } : CONSOLE_HEADER,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) noteSignedOut();
  if (res.status === 403 && method === "PUT") throw new Error(t("Check the local owner password."));
  if (res.status === 400) throw new Error(t("Check the issuer, client ID, console address and groups."));
  if (res.status === 409) throw new Error(t("Waiting for NTP. Enable time synchronization in System, then try again."));
  if (res.status === 429) throw new Error(t("Please wait a moment and try again."));
  if (res.status === 502) throw new Error(t("Cannot read the provider settings. Check the issuer and its HTTPS certificate."));
  if (!res.ok) throw new Error(t("request failed ({status})", { status: res.status }));
  return res.json() as Promise<T>;
}

export function loadOidc() {
  return request<{ config: OidcConfig | null; clockReady: boolean }>("", "GET");
}

export function saveOidc(config: OidcConfig | null, current: string) {
  return request<{ ok: boolean }>("", "PUT", { config, current });
}

export async function startOidc(test?: OidcConfig): Promise<string> {
  const { url } = await request<{ url: string }>("/start", "POST", test ? { test } : {});
  const target = new URL(url);
  if (target.protocol !== "https:" || target.username || target.password ||
      (test && target.origin !== new URL(test.issuer).origin)) {
    throw new Error(t("Invalid sign-in address."));
  }
  return target.href;
}

export function loadOidcPreview() {
  return request<OidcPreview>("/test", "GET");
}
