/*
 * SPDX-FileCopyrightText: 2026 ESP-KVM contributors
 * SPDX-License-Identifier: Apache-2.0
 */
import { strict as assert } from "node:assert";
import { test } from "node:test";

import { callbackPath, loadOidc, loadOidcPreview, mcpResourcePath, saveOidc, startOidc } from "../src/state/oidc";

const config = {
  issuer: "https://id.example",
  origin: "https://kvm.example",
  label: "SSO",
  clientId: "my-kvm",
  enabled: true,
  mcp: true,
  ownerGroup: "owners",
  viewerGroup: "",
};

test("sign-in navigates only to HTTPS and sends no credentials", async (ctx) => {
  const url = config.issuer + "/authorize?state=test";
  const mock = ctx.mock.method(globalThis, "fetch", async () => Response.json({ url }));
  assert.equal(await startOidc(), url);
  const [path, options] = mock.mock.calls[0].arguments as unknown as [string, RequestInit];
  assert.equal(path, "/api/v1/auth/oidc/start");
  assert.equal(options.method, "POST");
  assert.equal(options.cache, "no-store");
  assert.equal(new Headers(options.headers).get("X-ESP-KVM"), "1");
  assert.equal(options.body, "{}");
  for (const bad of ["javascript:alert(1)", "http://id.example", "https://id.example@bad.example"]) {
    mock.mock.mockImplementationOnce(async () => Response.json({ url: bad }));
    await assert.rejects(startOidc());
  }
});

test("test and save have separate payloads and the preview stays on the device", async (ctx) => {
  const url = config.issuer + "/authorize";
  const calls: [string, string, unknown][] = [];
  ctx.mock.method(globalThis, "fetch", async (path: string, opts: RequestInit) => {
    calls.push([path, opts.method!, opts.body ? JSON.parse(String(opts.body)) : null]);
    return Response.json({ url, config });
  });
  assert.equal(callbackPath, "/api/v1/auth/oidc/callback");
  assert.equal(mcpResourcePath, "/mcp");
  assert.deepEqual((await loadOidc()).config, config);
  assert.equal(await startOidc(config), url);
  await loadOidcPreview();
  await saveOidc(config, "local");
  await saveOidc(null, "local");
  const base = "/api/v1/auth/oidc";
  assert.deepEqual(calls, [
    [base, "GET", null],
    [base + "/start", "POST", { test: config }],
    [base + "/test", "GET", null],
    [base, "PUT", { current: "local", config }],
    [base, "PUT", { current: "local", config: null }],
  ]);
  await assert.rejects(startOidc({ ...config, issuer: "https://other.example" }));
});

test("a clock error leaves the local sign-in form usable", async (ctx) => {
  ctx.mock.method(globalThis, "fetch", async () => Response.json({}, { status: 409 }));
  await assert.rejects(startOidc(), /NTP/);
});
