import { afterEach, describe, expect, it, vi } from "vitest";

const pgState = vi.hoisted(() => ({
  connect: vi.fn(),
  end: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("pg", () => ({
  Pool: class {
    connect = pgState.connect;
    end = pgState.end;
  },
}));
vi.mock("@prisma/adapter-pg", () => ({ PrismaPg: class {} }));
vi.mock("@/generated/prisma/client", () => ({
  PrismaClient: class { $disconnect = vi.fn().mockResolvedValue(undefined); },
}));

const tick = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

describe("database health check lifecycle", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    delete process.env.DB_HEALTH_TIMEOUT_MS;
  });

  it("returns a successful probe and returns the client normally", async () => {
    const release = vi.fn();
    const client = { query: vi.fn().mockResolvedValue({}), release };
    pgState.connect.mockResolvedValue(client);
    const { checkDatabaseHealth } = await import("@/lib/db/prisma");
    await expect(checkDatabaseHealth()).resolves.toMatchObject({ connected: true });
    expect(client.query.mock.calls.map(([q]) => q)).toEqual([
      "BEGIN", expect.stringMatching(/^SET LOCAL statement_timeout = \d+$/), "SELECT 1", "COMMIT",
    ]);
    expect(release).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledWith();
  });

  it("bounds pending checkout and discards a late client once", async () => {
    vi.useFakeTimers();
    process.env.DB_HEALTH_TIMEOUT_MS = "1000";
    let resolveCheckout!: (client: never) => void;
    const checkout = new Promise<never>((resolve) => { resolveCheckout = resolve; });
    pgState.connect.mockReturnValue(checkout);
    const { checkDatabaseHealth } = await import("@/lib/db/prisma");
    const result = checkDatabaseHealth();
    await tick();
    await vi.advanceTimersByTimeAsync(750);
    await expect(result).resolves.toMatchObject({ connected: false });
    const release = vi.fn();
    resolveCheckout({ release } as never);
    await tick();
    expect(release).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledWith(true);
  });

  it("consumes a late checkout rejection without an unhandled rejection", async () => {
    vi.useFakeTimers();
    process.env.DB_HEALTH_TIMEOUT_MS = "1000";
    let rejectCheckout!: (reason: Error) => void;
    pgState.connect.mockReturnValue(new Promise((_, reject) => { rejectCheckout = reject; }));
    const { checkDatabaseHealth } = await import("@/lib/db/prisma");
    const result = checkDatabaseHealth();
    await tick();
    await vi.advanceTimersByTimeAsync(750);
    await expect(result).resolves.toMatchObject({ connected: false });
    rejectCheckout(new Error("late checkout failure"));
    await tick();
  });

  it("discards a stuck probe at the work deadline and coalesces concurrent checks", async () => {
    vi.useFakeTimers();
    process.env.DB_HEALTH_TIMEOUT_MS = "1000";
    let resolveCheckout!: (client: never) => void;
    const checkout = new Promise<never>((resolve) => { resolveCheckout = resolve; });
    pgState.connect.mockReturnValue(checkout);
    const { checkDatabaseHealth } = await import("@/lib/db/prisma");
    const first = checkDatabaseHealth();
    const second = checkDatabaseHealth();
    expect(pgState.connect).toHaveBeenCalledTimes(1);
    const queryStarted = vi.fn();
    const release = vi.fn();
    const client = {
      query: vi.fn().mockImplementation(() => { queryStarted(); return new Promise(() => undefined); }),
      release,
    };
    resolveCheckout(client as never);
    await tick();
    expect(queryStarted).toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(750);
    await expect(Promise.all([first, second])).resolves.toEqual([
      expect.objectContaining({ connected: false }),
      expect.objectContaining({ connected: false }),
    ]);
    expect(release).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledWith(true);
  }, 5000);
});
