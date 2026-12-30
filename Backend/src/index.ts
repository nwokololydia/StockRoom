import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import { createServer } from 'node:http'
import { Queue } from 'bullmq'
import { PrismaClient } from '@prisma/client'
import { Redis } from 'ioredis'
import { Server as SocketServer } from 'socket.io'
import { createMovementsRouter } from './movements.js'
import { createAuthRouter } from './authRoutes.js'

const app = express()
const httpServer = createServer(app)
const io = new SocketServer(httpServer, {
  cors: {
    origin: 'http://localhost:5173',
  },
})

app.use(cors({
  origin: 'http://localhost:5173',
})
)
app.use(express.json())

const prisma = new PrismaClient()

app.use('/auth', createAuthRouter(prisma))
app.use('/movements', createMovementsRouter(prisma))
const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379')
const queue = new Queue('stockroom-health', {
  connection: redis,
})

app.get('/health', async (_request, response) => {
  try {
    await prisma.$queryRaw`SELECT 1`
    await redis.ping()

    response.status(200).json({
      status: 'ok',
      database: 'connected',
      redis: 'connected',
    })
  } catch (error) {
    console.error('Health check failed', error)
    response.status(503).json({
      status: 'error',
      database: 'unavailable',
      redis: 'unavailable',
    })
  }
})

io.on('connection', (socket) => {
  console.log(`Socket connected: ${socket.id}`)

  socket.on('disconnect', () => {
    console.log(`Socket disconnected: ${socket.id}`)
  })
})

const port = Number(process.env.PORT ?? 4000)

httpServer.listen(port, () => {
  console.log(`StockRoom backend listening on http://localhost:${port}`)
})

async function shutdown() {
  await queue.close()
  await redis.quit()
  await prisma.$disconnect()
  httpServer.close()
}

process.on('SIGINT', () => {
  void shutdown()
})

process.on('SIGTERM', () => {
  void shutdown()
})
