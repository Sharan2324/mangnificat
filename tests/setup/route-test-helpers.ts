import { vi } from "vitest";
import { SESSION_COOKIE_NAME } from "@/lib/auth/cookies";

const cookieState = {
  sessionToken: undefined as string | undefined,
};

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === SESSION_COOKIE_NAME && cookieState.sessionToken
        ? { name, value: cookieState.sessionToken }
        : undefined,
  }),
}));

export function setMockSessionCookie(token: string | undefined) {
  cookieState.sessionToken = token;
}

export function clearMockSessionCookie() {
  cookieState.sessionToken = undefined;
}

export function extractSessionTokenFromResponse(res: Response): string | undefined {
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) return undefined;
  const match = setCookie.match(new RegExp(`${SESSION_COOKIE_NAME}=([^;]+)`));
  return match?.[1] || undefined;
}

export function jsonPostRequest(
  url: string,
  body: unknown,
  origin = "http://127.0.0.1:3100"
): Request {
  return new Request(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      origin,
      host: new URL(origin).host,
      "x-requested-with": "fetch",
    },
    body: JSON.stringify(body),
  });
}

export function jsonPatchRequest(
  url: string,
  body: unknown,
  origin = "http://127.0.0.1:3100"
): Request {
  return new Request(url, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      origin,
      host: new URL(origin).host,
      "x-requested-with": "fetch",
    },
    body: JSON.stringify(body),
  });
}

export function jsonPutRequest(
  url: string,
  body: unknown,
  origin = "http://127.0.0.1:3100"
): Request {
  return new Request(url, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      origin,
      host: new URL(origin).host,
      "x-requested-with": "fetch",
    },
    body: JSON.stringify(body),
  });
}

export function jsonDeleteRequest(
  url: string,
  body?: unknown,
  origin = "http://127.0.0.1:3100"
): Request {
  return new Request(url, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      origin,
      host: new URL(origin).host,
      "x-requested-with": "fetch",
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

export function getRequest(url: string): Request {
  return new Request(url, {
    method: "GET",
    headers: {
      host: "127.0.0.1:3100",
    },
  });
}
