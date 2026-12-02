import { describe, expect, it } from "vitest";
import { isAllowedPushEndpoint, parseReminderRequest } from "../src/api.ts";

describe("push endpoint allowlist", () => {
  it("AC6.4 accepts only HTTPS endpoints on the known push services", () => {
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(isAllowedPushEndpoint("https://web.push.apple.com/QH")).toBe(true);
    expect(isAllowedPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x")).toBe(
      true,
    );
    expect(isAllowedPushEndpoint("https://db5p.notify.windows.com/w/?token=x")).toBe(true);
    expect(isAllowedPushEndpoint("http://fcm.googleapis.com/fcm/send/abc")).toBe(false);
    expect(isAllowedPushEndpoint("https://evil.example/fcm.googleapis.com")).toBe(false);
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com.evil.example/")).toBe(false);
    expect(isAllowedPushEndpoint("https://push.services.mozilla.com.evil.example/")).toBe(false);
    expect(isAllowedPushEndpoint("https://user:pw@fcm.googleapis.com/x")).toBe(false);
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com:8443/x")).toBe(false);
    expect(isAllowedPushEndpoint("not a url")).toBe(false);
  });

  it("checks reminder ranges", () => {
    expect(parseReminderRequest({ sendAt: 1, payload: "", ttl: 60, urgency: "normal" })).toBeNull();
  });
});
