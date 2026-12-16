# Database Schema (ERD) & Prisma Design

## Nội dung Task 1: System & Database Design (Optimized for Real-time)

Thiết kế này do **Backend Architect** và **System Planner** phối hợp thực hiện. Phiên bản này tập trung sâu vào `GameSession` và `Player` để hỗ trợ tối đa cho Socket.io và Reconnection.

### 1. Prisma Schema Đề xuất

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  id            String    @id @default(uuid())
  username      String    @unique
  passwordHash  String
  wins          Int       @default(0)
  losses        Int       @default(0)
  createdAt     DateTime  @default(now())

  players       Player[]
}

model GameSession {
  id          String   @id @default(uuid())
  status      String   @default("WAITING") // WAITING, PLAYING, FINISHED
  version     Int      @default(1)         // Optimistic Concurrency Control (Version tracking)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  players       Player[]
  properties    Property[]
  transactions  Transaction[]
  boardState    BoardState?
}

model Player {
  id               String   @id @default(uuid())
  userId           String
  gameSessionId    String
  socketId         String?  // ID của Socket kết nối hiện tại
  connectionStatus String   @default("ONLINE") // ONLINE, OFFLINE
  lastSeen         DateTime @default(now()) // Phục vụ xử lý F5, ngắt kết nối tạm thời
  
  position         Int      @default(0) // Ô 0 - 39
  balance          Int      @default(1500)
  isBankrupt       Boolean  @default(false)
  jailTurns        Int      @default(0)
  turnOrder        Int      // Thứ tự đi (1, 2, 3, 4)

  user             User        @relation(fields: [userId], references: [id])
  gameSession      GameSession @relation(fields: [gameSessionId], references: [id])
  
  properties       Property[]
  transactionsSent Transaction[] @relation("FromPlayer")
  transactionsRecv Transaction[] @relation("ToPlayer")
}

model Property {
  id            String   @id @default(uuid())
  gameSessionId String
  position      Int      
  ownerId       String?
  isMortgaged   Boolean  @default(false) // Thế chấp
  houses        Int      @default(0)
  hotels        Int      @default(0)

  gameSession   GameSession @relation(fields: [gameSessionId], references: [id])
  owner         Player?     @relation(fields: [ownerId], references: [id])

  @@unique([gameSessionId, position]) // Mỗi ô đất trong 1 phòng là duy nhất
}

model Transaction {
  id            String   @id @default(uuid())
  gameSessionId String
  fromPlayerId  String?  // Null = Bank
  toPlayerId    String?  // Null = Bank
  amount        Int
  reason        String   // RENT, BUY, TAX, PASS_GO
  createdAt     DateTime @default(now())

  gameSession   GameSession @relation(fields: [gameSessionId], references: [id])
  fromPlayer    Player?     @relation("FromPlayer", fields: [fromPlayerId], references: [id])
  toPlayer      Player?     @relation("ToPlayer", fields: [toPlayerId], references: [id])
}

model BoardState {
  id               String   @id @default(uuid())
  gameSessionId    String   @unique
  currentTurnId    String?  // ID của Player đang đến lượt
  state            String   // WAITING_ROLL, WAITING_BUY, WAITING_PAY
  version          Int      @default(1) // Đảm bảo đồng bộ Event theo đúng thứ tự trên Client
  
  gameSession      GameSession @relation(fields: [gameSessionId], references: [id])
}
```

### 2. Mermaid ERD Diagram

```mermaid
erDiagram
    USER ||--o{ PLAYER : becomes
    GAME_SESSION ||--|{ PLAYER : contains
    GAME_SESSION ||--o{ PROPERTY : has
    GAME_SESSION ||--o{ TRANSACTION : records
    GAME_SESSION ||--o| BOARD_STATE : tracks
    
    PLAYER ||--o{ PROPERTY : owns
    PLAYER ||--o{ TRANSACTION : makes
    PLAYER ||--o{ TRANSACTION : receives

    USER {
        string id PK
        string username
        string passwordHash
        int wins
    }
    GAME_SESSION {
        string id PK
        string status
        int version
        datetime createdAt
    }
    PLAYER {
        string id PK
        string socketId
        string connectionStatus
        datetime lastSeen
        int position
        int balance
        boolean isBankrupt
    }
    PROPERTY {
        string id PK
        int position
        boolean isMortgaged
        int houses
    }
    TRANSACTION {
        string id PK
        int amount
        string reason
    }
    BOARD_STATE {
        string id PK
        string currentTurnId
        string state
        int version
    }
```
