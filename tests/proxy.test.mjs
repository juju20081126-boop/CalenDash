import { test } from "node:test";
import assert from "node:assert/strict";
import { isBlockedAddress, isLocalHostHeader } from "../server/icsProxy.js";

test("refuses loopback, private, link-local and mapped addresses", () => {
  for (const ip of [
    "127.0.0.1", "10.1.2.3", "172.16.5.4", "192.168.1.1", "169.254.169.254",
    "0.0.0.0", "100.64.0.1", "::1", "::", "fd12:3456::1", "fe80::1",
    "::ffff:127.0.0.1", "::ffff:192.168.0.10", "[::1]", "not-an-ip",
  ]) {
    assert.equal(isBlockedAddress(ip), true, ip);
  }
});

test("allows public addresses", () => {
  for (const ip of ["142.250.72.14", "8.8.8.8", "2607:f8b0:4005:80a::200e", "172.32.0.1"]) {
    assert.equal(isBlockedAddress(ip), false, ip);
  }
});

test("only accepts requests addressed to localhost", () => {
  assert.equal(isLocalHostHeader("localhost:5173"), true);
  assert.equal(isLocalHostHeader("127.0.0.1:5173"), true);
  assert.equal(isLocalHostHeader("[::1]:5173"), true);
  assert.equal(isLocalHostHeader("evil.example.com:5173"), false);
  assert.equal(isLocalHostHeader("localhost.evil.com"), false);
  assert.equal(isLocalHostHeader(undefined), false);
});
