import { describe, expect, it } from "vitest";
import { assertSameOriginRequest } from "@/lib/auth/csrf";
import { ForbiddenError } from "@/lib/errors/app-error";

describe("CSRF same-origin enforcement", () => {
  it("allows GET requests without Origin", () => {
    const req = new Request("http://127.0.0.1:3100/api/events", {
      method: "GET",
    });
    expect(() => assertSameOriginRequest(req)).not.toThrow();
  });

  it("allows same-origin POST requests", () => {
    const req = new Request("http://127.0.0.1:3100/api/auth/login", {
      method: "POST",
      headers: {
        origin: "http://127.0.0.1:3100",
        host: "127.0.0.1:3100",
      },
    });
    expect(() => assertSameOriginRequest(req)).not.toThrow();
  });

  it("blocks cross-origin POST requests", () => {
    const req = new Request("http://127.0.0.1:3100/api/auth/login", {
      method: "POST",
      headers: {
        origin: "https://evil.example",
        host: "127.0.0.1:3100",
      },
    });
    expect(() => assertSameOriginRequest(req)).toThrow(ForbiddenError);
  });

  it("blocks cross-origin Referer on DELETE", () => {
    const req = new Request("http://127.0.0.1:3100/api/events/123", {
      method: "DELETE",
      headers: {
        referer: "https://attacker.test/form",
        host: "127.0.0.1:3100",
      },
    });
    expect(() => assertSameOriginRequest(req)).toThrow(ForbiddenError);
  });

  it("blocks simple form POST without Origin/Referer or X-Requested-With", () => {
    const req = new Request("http://127.0.0.1:3100/api/auth/login", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
      },
    });
    expect(() => assertSameOriginRequest(req)).toThrow(ForbiddenError);
  });

  it("blocks multipart/form-data POST without Origin/Referer or X-Requested-With", () => {
    const req = new Request("http://127.0.0.1:3100/api/media", {
      method: "POST",
      headers: {
        "content-type": "multipart/form-data; boundary=----abc",
      },
    });
    expect(() => assertSameOriginRequest(req)).toThrow(ForbiddenError);
  });

  it("blocks Origin: null and spoofed X-Forwarded-Host", () => {
    const nullOriginReq = new Request("http://127.0.0.1:3100/api/auth/login", {
      method: "POST",
      headers: {
        origin: "null",
        host: "127.0.0.1:3100",
      },
    });
    expect(() => assertSameOriginRequest(nullOriginReq)).toThrow(ForbiddenError);

    const spoofedForwardReq = new Request("http://127.0.0.1:3100/api/auth/login", {
      method: "POST",
      headers: {
        origin: "https://evil.example",
        "x-forwarded-host": "evil.example",
        "x-forwarded-proto": "https",
        host: "127.0.0.1:3100",
      },
    });
    expect(() => assertSameOriginRequest(spoofedForwardReq)).toThrow(ForbiddenError);
  });

  it("blocks cross-site Sec-Fetch-Site headers", () => {
    const req = new Request("http://127.0.0.1:3100/api/auth/login", {
      method: "POST",
      headers: {
        origin: "http://127.0.0.1:3100",
        host: "127.0.0.1:3100",
        "sec-fetch-site": "cross-site",
      },
    });
    expect(() => assertSameOriginRequest(req)).toThrow(ForbiddenError);
  });
});
