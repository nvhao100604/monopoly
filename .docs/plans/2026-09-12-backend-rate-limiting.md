# Backend Rate Limiting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add rate limiting to `apps/monopoly_be` — a global default limit for all REST endpoints, a tighter override for the OTP endpoint, and a custom per-socket limiter for all 21 Socket.io gameplay events — so none of them can be spammed/abused.

**Architecture:** REST rate limiting uses `@nestjs/throttler`'s built-in `ThrottlerGuard` registered globally via `APP_GUARD`, with a per-route `@Throttle()` override on `POST /auth/send-otp`. Socket.io has no equivalent built-in support in this Nest version, so a small custom `WsThrottlerGuard` (in-memory sliding window keyed by `client.id`) is applied at the `GameGateway` class level via `@UseGuards`, and its per-socket state is cleared in `handleDisconnect` to avoid unbounded growth.

**Tech Stack:** NestJS 11, `@nestjs/throttler` (v6.x, install via pnpm — compatible with Nest 10/11 peer range), Socket.io 4.8, Jest + Supertest for e2e, Jest for unit tests.

**Spec:** This plan was scoped directly in chat during brainstorming (bounded path — no separate spec file). Design agreed with the user:
- Storage: in-memory (single BE instance, no Redis in the stack).
- REST default: 20 req/minute/IP; `POST /auth/send-otp` override: 3 req/5 minutes/IP.
- Socket.io default: 10 events/second/connection, applied uniformly to all 21 `@SubscribeMessage` handlers in `GameGateway`.
- On socket limit exceeded: drop the event, emit `RATE_LIMIT_EXCEEDED` back to the same socket, do NOT disconnect.

## Global Constraints

- Backend commands: `cd apps/monopoly_be && pnpm run lint`, `pnpm run test`, `pnpm run test:e2e`.
- REST default throttle: `ttl: 60000` (ms), `limit: 20`.
- `POST /auth/send-otp` throttle override: `ttl: 300000` (ms), `limit: 3`.
- Socket.io per-connection limit: 10 events per 1000ms sliding window, uniform across all events — no per-event-type tuning in this plan.
- `@nestjs/throttler`'s `ttl` values are in **milliseconds** (v5+ API) — do not use seconds.
- Do not touch `.docs/FEATURES_DONE.md`, `GAMEPLAY_GUIDE.md`, `DEPLOYMENT_PHASE_PLAN.md`, `.docs/logic/game-rules.md` — out of scope.
- Existing lint/test suite is currently 100% green (0 errors, 0 warnings) — every task must keep it that way.

---

### Task 1: Global default REST rate limit (`ThrottlerModule` + `APP_GUARD`)

**Files:**
- Create: `apps/monopoly_be/test/throttler-global.e2e-spec.ts`
- Modify: `apps/monopoly_be/src/app.module.ts`
- Modify: `apps/monopoly_be/package.json` (adds `@nestjs/throttler` — via `pnpm add`, not hand-edited)

**Interfaces:**
- Produces: `ThrottlerModule` registered globally in `AppModule` with a throttler named `default` (`ttl: 60000, limit: 20`), and `ThrottlerGuard` bound as `APP_GUARD` — Task 2 relies on this being in place before its per-route `@Throttle()` override can take effect.

- [ ] **Step 1: Write the failing e2e test**

Create `apps/monopoly_be/test/throttler-global.e2e-spec.ts`:

```ts
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

describe('Global rate limit (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET / — chặn request thứ 21 trong cùng 1 phút', async () => {
    for (let i = 0; i < 20; i++) {
      await request(app.getHttpServer()).get('/').expect(200);
    }

    await request(app.getHttpServer()).get('/').expect(429);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd apps/monopoly_be && pnpm run test:e2e -- throttler-global`
Expected: FAIL — the 21st request returns `200`, not `429` (no guard registered yet).

- [ ] **Step 3: Install `@nestjs/throttler`**

```bash
cd apps/monopoly_be
pnpm add @nestjs/throttler
```

Confirm the installed version in `package.json` dependencies satisfies `^6.0.0` (peer-compatible with NestJS 11). If pnpm resolves a `5.x` version instead, re-run with `pnpm add @nestjs/throttler@^6`.

- [ ] **Step 4: Register `ThrottlerModule` and `APP_GUARD` in `app.module.ts`**

Replace the full contents of `apps/monopoly_be/src/app.module.ts` with:

```ts
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { GameModule } from './game/game.module';
import { AuthModule } from './auth/auth.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath: ['.env.local', '.env'],
      isGlobal: true,
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 20,
      },
    ]),
    PrismaModule,
    GameModule,
    AuthModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `cd apps/monopoly_be && pnpm run test:e2e -- throttler-global`
Expected: PASS.

- [ ] **Step 6: Run the full existing e2e suite to confirm no regression**

Run: `cd apps/monopoly_be && pnpm run test:e2e`
Expected: PASS (includes the pre-existing `test/app.e2e-spec.ts`, which sends only one request per test run and stays well under the new global limit).

- [ ] **Step 7: Commit**

```bash
cd apps/monopoly_be
git add package.json pnpm-lock.yaml src/app.module.ts test/throttler-global.e2e-spec.ts
git commit -m "feat(be): add global REST rate limit via ThrottlerModule"
```

---

### Task 2: Tighter rate limit override on `POST /auth/send-otp`

**Files:**
- Create: `apps/monopoly_be/test/throttler-send-otp.e2e-spec.ts`
- Modify: `apps/monopoly_be/src/auth/auth.controller.ts`

**Interfaces:**
- Consumes: the `default`-named throttler config registered in Task 1 (`ThrottlerModule.forRoot([{ ttl: 60000, limit: 20 }])`) — `@Throttle({ default: { ... } })` overrides that same `default` entry for this one route.

- [ ] **Step 1: Write the failing e2e test**

Create `apps/monopoly_be/test/throttler-send-otp.e2e-spec.ts`:

```ts
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { AuthService } from './../src/auth/auth.service';

describe('send-otp rate limit (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AuthService)
      .useValue({
        sendOtp: jest.fn().mockResolvedValue({ message: 'OTP sent' }),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('POST /auth/send-otp — chặn request thứ 4 trong cùng 5 phút', async () => {
    const email = 'ratelimit-test@example.com';

    for (let i = 0; i < 3; i++) {
      await request(app.getHttpServer())
        .post('/auth/send-otp')
        .send({ email })
        .expect(201);
    }

    await request(app.getHttpServer())
      .post('/auth/send-otp')
      .send({ email })
      .expect(429);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd apps/monopoly_be && pnpm run test:e2e -- throttler-send-otp`
Expected: FAIL — the 4th request returns `201` (still under the global 20/60s limit from Task 1; no per-route override yet).

- [ ] **Step 3: Add the `@Throttle` override**

In `apps/monopoly_be/src/auth/auth.controller.ts`, add the import and decorator:

```ts
import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Request,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { AuthenticatedRequest } from './types/request.types';
```

Then change the `sendOtp` handler to:

```ts
  /**
   * POST /auth/send-otp
   * Body: { email: string }
   * Gửi OTP về email người dùng
   */
  @Throttle({ default: { limit: 3, ttl: 300000 } })
  @Post('send-otp')
  async sendOtp(@Body() body: { email: string }) {
    if (!body.email || !body.email.includes('@')) {
      throw new BadRequestException('Email không hợp lệ');
    }
    return this.authService.sendOtp(body.email);
  }
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd apps/monopoly_be && pnpm run test:e2e -- throttler-send-otp`
Expected: PASS.

- [ ] **Step 5: Run the full e2e suite to confirm no regression**

Run: `cd apps/monopoly_be && pnpm run test:e2e`
Expected: PASS (all 3 e2e spec files green).

- [ ] **Step 6: Commit**

```bash
cd apps/monopoly_be
git add src/auth/auth.controller.ts test/throttler-send-otp.e2e-spec.ts
git commit -m "feat(be): tighten rate limit on POST /auth/send-otp to 3 per 5 minutes"
```

---

### Task 3: `WsThrottlerGuard` for Socket.io gameplay events

**Files:**
- Create: `apps/monopoly_be/src/game/guards/ws-throttler.guard.ts`
- Create: `apps/monopoly_be/src/game/guards/ws-throttler.guard.spec.ts`
- Modify: `apps/monopoly_be/src/game/game.gateway.ts`
- Modify: `apps/monopoly_be/src/game/game.module.ts`

**Interfaces:**
- Produces: `WsThrottlerGuard` class with `canActivate(context: ExecutionContext): boolean` (standard Nest `CanActivate`) and `clearClient(clientId: string): void` — Task 3's own gateway wiring is the only consumer of `clearClient`, called from `GameGateway.handleDisconnect`.

- [ ] **Step 1: Write the failing unit test**

Create `apps/monopoly_be/src/game/guards/ws-throttler.guard.spec.ts`:

```ts
import { ExecutionContext } from '@nestjs/common';
import { WsThrottlerGuard } from './ws-throttler.guard';

function createMockContext(
  clientId: string,
  pattern: string,
  emit: jest.Mock,
): ExecutionContext {
  const client = { id: clientId, emit };
  return {
    switchToWs: () => ({
      getClient: () => client,
      getPattern: () => pattern,
      getData: () => ({}),
    }),
  } as unknown as ExecutionContext;
}

describe('WsThrottlerGuard', () => {
  let guard: WsThrottlerGuard;

  beforeEach(() => {
    guard = new WsThrottlerGuard();
  });

  it('cho phép tối đa 10 event/giây trên cùng 1 socket', () => {
    const emit = jest.fn();
    const context = createMockContext('socket-1', 'ROLL_DICE', emit);

    for (let i = 0; i < 10; i++) {
      expect(guard.canActivate(context)).toBe(true);
    }
    expect(emit).not.toHaveBeenCalled();
  });

  it('chặn event thứ 11 trong cùng 1 giây và emit RATE_LIMIT_EXCEEDED', () => {
    const emit = jest.fn();
    const context = createMockContext('socket-2', 'PLACE_BID', emit);

    for (let i = 0; i < 10; i++) {
      guard.canActivate(context);
    }
    const allowed = guard.canActivate(context);

    expect(allowed).toBe(false);
    expect(emit).toHaveBeenCalledWith('RATE_LIMIT_EXCEEDED', {
      event: 'PLACE_BID',
      message: expect.stringContaining('quá nhanh'),
    });
  });

  it('2 socket khác nhau có bộ đếm độc lập', () => {
    const emitA = jest.fn();
    const emitB = jest.fn();
    const contextA = createMockContext('socket-a', 'ROLL_DICE', emitA);
    const contextB = createMockContext('socket-b', 'ROLL_DICE', emitB);

    for (let i = 0; i < 10; i++) {
      guard.canActivate(contextA);
    }
    expect(guard.canActivate(contextB)).toBe(true);
  });

  it('cho phép lại sau khi qua window 1 giây', () => {
    const emit = jest.fn();
    const context = createMockContext('socket-3', 'ROLL_DICE', emit);
    const nowSpy = jest.spyOn(Date, 'now');

    nowSpy.mockReturnValue(1_000_000);
    for (let i = 0; i < 10; i++) {
      guard.canActivate(context);
    }
    expect(guard.canActivate(context)).toBe(false);

    nowSpy.mockReturnValue(1_000_000 + 1_001);
    expect(guard.canActivate(context)).toBe(true);

    nowSpy.mockRestore();
  });

  it('clearClient — xoá bộ đếm của 1 socket, cho phép lại ngay', () => {
    const emit = jest.fn();
    const context = createMockContext('socket-4', 'ROLL_DICE', emit);

    for (let i = 0; i < 10; i++) {
      guard.canActivate(context);
    }
    expect(guard.canActivate(context)).toBe(false);

    guard.clearClient('socket-4');

    expect(guard.canActivate(context)).toBe(true);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd apps/monopoly_be && pnpm run test -- ws-throttler.guard.spec.ts`
Expected: FAIL with a module-not-found error for `./ws-throttler.guard` (file doesn't exist yet).

- [ ] **Step 3: Implement the guard**

Create `apps/monopoly_be/src/game/guards/ws-throttler.guard.ts`:

```ts
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Socket } from 'socket.io';

const WINDOW_MS = 1000;
const MAX_EVENTS_PER_WINDOW = 10;

/**
 * Per-socket sliding-window rate limiter for Socket.io gameplay events.
 * Applied class-wide on GameGateway via @UseGuards — see game.gateway.ts.
 */
@Injectable()
export class WsThrottlerGuard implements CanActivate {
  private readonly hits = new Map<string, number[]>();

  canActivate(context: ExecutionContext): boolean {
    const wsContext = context.switchToWs();
    const client = wsContext.getClient<Socket>();
    const eventName = wsContext.getPattern();
    const now = Date.now();

    const timestamps = this.hits.get(client.id) ?? [];
    const recent = timestamps.filter((t) => now - t < WINDOW_MS);

    if (recent.length >= MAX_EVENTS_PER_WINDOW) {
      this.hits.set(client.id, recent);
      client.emit('RATE_LIMIT_EXCEEDED', {
        event: eventName,
        message: `Bạn đang thao tác quá nhanh, vui lòng thử lại sau ${WINDOW_MS}ms.`,
      });
      return false;
    }

    recent.push(now);
    this.hits.set(client.id, recent);
    return true;
  }

  /** Called from GameGateway.handleDisconnect to avoid unbounded Map growth. */
  clearClient(clientId: string): void {
    this.hits.delete(clientId);
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd apps/monopoly_be && pnpm run test -- ws-throttler.guard.spec.ts`
Expected: PASS (all 5 test cases).

- [ ] **Step 5: Register the guard as a provider in `game.module.ts`**

In `apps/monopoly_be/src/game/game.module.ts`, add the import and register it as a provider (it must be a real provider, not just referenced by class, so the same instance used by `@UseGuards` is also injectable into `GameGateway`'s constructor in Step 6):

```ts
import { Module } from '@nestjs/common';
import { GameGateway } from './game.gateway';
import { GameController } from './game.controller';
import { GameEngineService } from './engine/game-engine.service';
import { RoomService } from './services/room.service';
import { TurnService } from './services/turn.service';
import { PropertyService } from './services/property.service';
import { ActionService } from './services/action.service';
import { WsThrottlerGuard } from './guards/ws-throttler.guard';

@Module({
  controllers: [GameController],
  providers: [
    GameGateway,
    GameEngineService,
    RoomService,
    TurnService,
    PropertyService,
    ActionService,
    WsThrottlerGuard,
  ],
  exports: [RoomService, TurnService, PropertyService, ActionService],
})
export class GameModule {}
```

- [ ] **Step 6: Wire the guard into `GameGateway`**

In `apps/monopoly_be/src/game/game.gateway.ts`:

1. Add to the top import block:

```ts
import { UseGuards } from '@nestjs/common';
import { WsThrottlerGuard } from './guards/ws-throttler.guard';
```

2. Add `@UseGuards(WsThrottlerGuard)` directly above the existing `@WebSocketGateway({...})` decorator:

```ts
@UseGuards(WsThrottlerGuard)
@WebSocketGateway({
  cors: {
    origin: '*',
  },
  namespace: '/game',
})
export class GameGateway implements OnGatewayConnection, OnGatewayDisconnect {
```

3. Add `wsThrottlerGuard` to the constructor:

```ts
  constructor(
    private readonly roomService: RoomService,
    private readonly turnService: TurnService,
    private readonly propertyService: PropertyService,
    private readonly actionService: ActionService,
    private readonly wsThrottlerGuard: WsThrottlerGuard,
  ) {}
```

4. Update `handleDisconnect` to clear the guard's per-socket state:

```ts
  handleDisconnect(client: Socket) {
    console.log(`Client disconnected: ${client.id}`);
    this.wsThrottlerGuard.clearClient(client.id);
  }
```

- [ ] **Step 7: Run the full unit test suite to confirm no regression**

Run: `cd apps/monopoly_be && pnpm run test`
Expected: PASS (all existing suites plus the new `ws-throttler.guard.spec.ts`).

- [ ] **Step 8: Run lint**

Run: `cd apps/monopoly_be && pnpm run lint`
Expected: 0 errors, 0 warnings (matches the current clean baseline — see Global Constraints).

- [ ] **Step 9: Commit**

```bash
cd apps/monopoly_be
git add src/game/guards/ws-throttler.guard.ts src/game/guards/ws-throttler.guard.spec.ts src/game/game.gateway.ts src/game/game.module.ts
git commit -m "feat(be): add per-socket rate limiting to GameGateway events"
```

---

## Final Cross-Check (run after all 3 tasks complete)

- [ ] Run the full suite once more end-to-end: `cd apps/monopoly_be && pnpm run lint && pnpm run test && pnpm run test:e2e` — expect 0 errors/warnings and all green.
- [ ] Confirm `apps/monopoly_be/.husky/pre-push` (`pnpm run lint && pnpm run test`) now passes cleanly given the above.
- [ ] Manually sanity-check via `pnpm run dev` (backend) + a Socket.io client of your choice: emit `ROLL_DICE` 11 times rapidly on the same socket within 1 second and confirm a `RATE_LIMIT_EXCEEDED` event arrives without the socket disconnecting.
