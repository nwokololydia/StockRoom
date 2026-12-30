import 'dotenv/config'
import cors from 'cors'
import express from 'express'
import { createServer } from 'node:http'
import type { NextFunction, Request, Response } from 'express'
import bcrypt from 'bcryptjs'
import jwt, { type JwtPayload } from 'jsonwebtoken'
import { PrismaClient } from '@prisma/client'
import { purchaseOrderRouter } from './purchaseOrders.js'
import { initSocket } from './socket.js'
import { transferRouter } from './transfers.js'

const app = express()
const httpServer = createServer(app)
initSocket(httpServer)
const prisma = new PrismaClient()

function requireEnv(name: string): string {
  const value = process.env[name]

  if (!value) {
    throw new Error(`${name} is required`)
  }

  return value
}

const jwtSecret = requireEnv('JWT_SECRET')

const allowedOrigins = new Set(
  [
    'http://localhost:5173',
    process.env.FRONTEND_URL,
    process.env.ALLOWED_ORIGINS,
  ]
    .filter((value): value is string => Boolean(value))
    .flatMap((value) => value.split(','))
    .map((value) => value.trim())
    .filter(Boolean),
)

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true)
        return
      }

      callback(new Error(`Origin ${origin} is not allowed by CORS`))
    },
  }),
)
app.use(express.json())

type AuthenticatedUser = {
  id: string
  email: string
  role: string
}

type AuthenticatedRequest = Request & {
  user: AuthenticatedUser
}

function authenticate(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  const authorization = request.headers.authorization
  const token = authorization?.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length)
    : undefined

  if (!token) {
    response.status(401).json({ error: 'Authentication required' })
    return
  }

  try {
    const payload = jwt.verify(token, jwtSecret) as JwtPayload

    if (
      typeof payload !== 'object' ||
      typeof payload.sub !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.role !== 'string'
    ) {
      response.status(401).json({ error: 'Invalid authentication token' })
      return
    }

    ;(request as AuthenticatedRequest).user = {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
    }
    next()
  } catch {
    response.status(401).json({ error: 'Invalid authentication token' })
  }
}

app.get('/health', async (_request, response) => {
  try {
    await prisma.$queryRaw`SELECT 1`

    response.status(200).json({
      status: 'ok',
      database: 'connected',
    })
  } catch (error) {
    console.error('Health check failed', error)
    response.status(503).json({
      status: 'error',
      database: 'unavailable',
    })
  }
})

app.post('/api/auth/login', async (request, response) => {
  const email =
    typeof request.body?.email === 'string'
      ? request.body.email.trim().toLowerCase()
      : ''
  const password =
    typeof request.body?.password === 'string' ? request.body.password : ''

  if (!email || !password) {
    response.status(400).json({ error: 'Email and password are required' })
    return
  }

  try {
    const staff = await prisma.staff.findUnique({ where: { email } })

    if (!staff || !(await bcrypt.compare(password, staff.passwordHash))) {
      response.status(401).json({ error: 'Invalid email or password' })
      return
    }

    const token = jwt.sign(
      { email: staff.email, role: staff.role },
      jwtSecret,
      {
        subject: staff.id,
        expiresIn: '8h',
      },
    )

    response.json({
      token,
      user: {
        id: staff.id,
        email: staff.email,
        role: staff.role,
      },
    })
  } catch (error) {
    console.error('Login failed', error)
    response.status(500).json({ error: 'Unable to log in' })
  }
})

app.get('/api/me', authenticate, async (request, response) => {
  const authenticatedRequest = request as AuthenticatedRequest

  try {
    const staff = await prisma.staff.findUnique({
      where: { id: authenticatedRequest.user.id },
      select: {
        id: true,
        email: true,
        role: true,
        company: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    })

    if (!staff) {
      response.status(401).json({ error: 'Authenticated user not found' })
      return
    }

    response.json(staff)
  } catch (error) {
    console.error('Profile lookup failed', error)
    response.status(500).json({ error: 'Unable to load profile' })
  }
})

app.get('/api/inventory/summary', authenticate, async (_request, response) => {
  try {
    const items = await prisma.item.findMany({
      orderBy: [{ company: { name: 'asc' } }, { site: { name: 'asc' } }, { sku: 'asc' }],
      select: {
        id: true,
        sku: true,
        name: true,
        unit: true,
        grade: true,
        quantity: true,
        company: {
          select: {
            id: true,
            name: true,
          },
        },
        site: {
          select: {
            id: true,
            name: true,
            location: true,
          },
        },
      },
    })

    response.json({
      rows: items.map((item) => ({
        itemId: item.id,
        sku: item.sku,
        itemName: item.name,
        unit: item.unit,
        grade: item.grade,
        quantity: item.quantity,
        companyId: item.company.id,
        companyName: item.company.name,
        siteId: item.site.id,
        siteName: item.site.name,
        location: item.site.location,
      })),
    })
  } catch (error) {
    console.error('Inventory summary failed', error)
    response.status(500).json({ error: 'Unable to load inventory summary' })
  }
})
app.use('/api/purchase-orders', authenticate, purchaseOrderRouter(prisma))
app.use('/api/transfers', authenticate, transferRouter(prisma))
app.use(
  (
    error: unknown,
    _request: Request,
    response: Response,
    _next: NextFunction,
  ) => {
    console.error('Request failed', error)
    const status =
      error instanceof Error && error.message.includes('not allowed by CORS')
        ? 403
        : 500
    response.status(status).json({
      error: status === 403 ? 'Origin not allowed' : 'Unexpected server error',
    })
  },
)

const port = Number(process.env.PORT ?? 4000)

httpServer.listen(port, () => {
  console.log(`StockRoom backend listening on port ${port}`)
})

async function shutdown() {
  await prisma.$disconnect()
  httpServer.close()
}

process.on('SIGINT', () => {
  void shutdown()
})

process.on('SIGTERM', () => {
  void shutdown()
})
