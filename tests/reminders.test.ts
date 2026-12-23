import { describe, expect, it } from "vitest";
import { DISMISS_MS, detectDevice, pickInstall } from "@/lib/reminders";

const UA = {
  iphoneSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1",
  iphoneMessenger:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/490.0.0.40.109;FBBV/1;FBDV/iPhone15,2]",
  androidChrome: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  androidMessenger:
    "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/490.0.0.27.109;]",
  ipadDesktop: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15",
  desktopChrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

describe("detectDevice", () => {
  it("tells iPhone, Android, iPad and desktop apart, and spots app browsers", () => {
    expect(detectDevice(UA.iphoneSafari, 5)).toEqual({ os: "ios", inApp: false });
    expect(detectDevice(UA.iphoneMessenger, 5)).toEqual({ os: "ios", inApp: true });
    expect(detectDevice(UA.androidChrome, 5)).toEqual({ os: "android", inApp: false });
    expect(detectDevice(UA.androidMessenger, 5)).toEqual({ os: "android", inApp: true });
    expect(detectDevice(UA.ipadDesktop, 5)).toEqual({ os: "ios", inApp: false });
    expect(detectDevice(UA.ipadDesktop, 0)).toEqual({ os: null, inApp: false });
    expect(detectDevice(UA.desktopChrome, 0)).toEqual({ os: null, inApp: false });
  });
});

const NOW = 1_800_000_000_000;
const DAY = 24 * 60 * 60 * 1000;
const base = { os: "android" as const, inApp: false, standalone: false, canPrompt: false, now: NOW };

describe("pickInstall", () => {
  const pick = (i: Partial<Parameters<typeof pickInstall>[0]>) => pickInstall({ ...base, ...i });
  it("picks the instructions for each kind of phone", () => {
    expect(pick({ canPrompt: true })).toBe("prompt");
    expect(pick({})).toBe("android-menu");
    expect(pick({ os: "ios" })).toBe("ios");
    expect(pick({ os: "ios", inApp: true })).toBe("in-app-ios");
    expect(pick({ inApp: true, canPrompt: true })).toBe("in-app-android");
  });
  it("shows nothing on a computer or once installed", () => {
    expect(pick({ os: null })).toBeNull();
    expect(pick({ standalone: true })).toBeNull();
  });
  it("stays hidden for 7 days after Not now", () => {
    expect(DISMISS_MS).toBe(7 * DAY);
    expect(pick({ dismissedAt: NOW - 6 * DAY })).toBeNull();
    expect(pick({ dismissedAt: NOW - 8 * DAY })).toBe("android-menu");
  });
});
