
import 'dotenv/config'
import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'
import { PrismaClient } from '@prisma/client'
import express from 'express'
import jwt from 'jsonwebtoken'
import { createMovementsRouter } from './movements.js'

const prisma = new PrismaClient()
const app = express()

app.use(express.json())
app.use('/movements', createMovementsRouter(prisma))

const server = app.listen(0)
let url = ''

let companyA = {
  companyId: 0,
  siteId: 0,
  variantId: 0,
}

let companyB = {
  companyId: 0,
  siteId: 0,
  variantId: 0,
}

function createToken(companyId: number, userId: number) {
  const secret = process.env.JWT_SECRET

  assert.ok(secret, 'JWT_SECRET must be configured')

  return jwt.sign(
    { companyId, userId },
    secret,
    {
      subject: String(userId),
      expiresIn: '1h',
    },
  )
}

before(async () => {
  await new Promise<void>((resolve) => {
    server.once('listening', resolve)
  })

  url = `http://localhost:${(server.address() as AddressInfo).port}/movements`

  // Create Company A
  const company1 = await prisma.company.create({
    data: { name: 'Isolation Test Company A' },
  })

  const site1 = await prisma.site.create({
    data: {
      name: 'Company A Site',
      companyId: company1.id,
    },
  })

  const item1 = await prisma.item.create({
    data: {
      name: 'Company A Cement',
      companyId: company1.id,
    },
  })

  const variant1 = await prisma.itemVariant.create({
    data: {
      code: 'TEST-A',
      name: '50kg bag',
      companyId: company1.id,
      itemId: item1.id,
    },
  })

  companyA = {
    companyId: company1.id,
    siteId: site1.id,
    variantId: variant1.id,
  }

  // Create Company B
  const company2 = await prisma.company.create({
    data: { name: 'Isolation Test Company B' },
  })

  const site2 = await prisma.site.create({
    data: {
      name: 'Company B Site',
      companyId: company2.id,
    },
  })

  const item2 = await prisma.item.create({
    data: {
      name: 'Company B Cement',
      companyId: company2.id,
    },
  })

  const variant2 = await prisma.itemVariant.create({
    data: {
      code: 'TEST-B',
      name: '50kg bag',
      companyId: company2.id,
      itemId: item2.id,
    },
  })

  companyB = {
    companyId: company2.id,
    siteId: site2.id,
    variantId: variant2.id,
  }
})

after(async () => {
  if (companyA.companyId && companyB.companyId) {
    await prisma.movement.deleteMany({
      where: {
        companyId: {
          in: [companyA.companyId, companyB.companyId],
        },
      },
    })

    await prisma.itemVariant.deleteMany({
      where: {
        companyId: {
          in: [companyA.companyId, companyB.companyId],
        },
      },
    })

    await prisma.item.deleteMany({
      where: {
        companyId: {
          in: [companyA.companyId, companyB.companyId],
        },
      },
    })

    await prisma.site.deleteMany({
      where: {
        companyId: {
          in: [companyA.companyId, companyB.companyId],
        },
      },
    })

    await prisma.company.deleteMany({
      where: {
        id: {
          in: [companyA.companyId, companyB.companyId],
        },
      },
    })
  }

  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error)
      else resolve()
    })
  })

  await prisma.$disconnect()
})

// Add movement using authenticated company
function add(
  company: typeof companyA,
  userId: number,
  quantity: number,
) {
  return fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${createToken(company.companyId, userId)}`,
    },
    body: JSON.stringify({
      siteId: company.siteId,
      variantId: company.variantId,
      quantity,
    }),
  })
}

// Test 1: Stock calculation
test('stock on hand is the sum of movements', async () => {
  assert.equal((await add(companyA, 1, 10)).status, 201)
  assert.equal((await add(companyA, 1, -3)).status, 201)

  const query = new URLSearchParams({
    siteId: String(companyA.siteId),
    variantId: String(companyA.variantId),
  })

  const response = await fetch(`${url}/stock?${query}`, {
    headers: {
      Authorization: `Bearer ${createToken(companyA.companyId, 1)}`,
    },
  })

  assert.equal(response.status, 200)

  const body = (await response.json()) as {
    stockOnHand: number
  }

  assert.equal(body.stockOnHand, 7)
})

// Test 2: Actor and timestamp
test('each movement stores authenticated actor and timestamp', async () => {
  const response = await add(companyA, 1, 1)

  assert.equal(response.status, 201)

  const movement = (await response.json()) as {
    actor: string
    createdAt: string
  }

  assert.equal(movement.actor, 'user:1')
  assert.ok(movement.createdAt)
})

// Test 3: Company A cannot read Company B stock
test('Company A cannot access Company B stock', async () => {
  // First create stock belonging to Company B
  assert.equal((await add(companyB, 2, 20)).status, 201)

  const query = new URLSearchParams({
    siteId: String(companyB.siteId),
    variantId: String(companyB.variantId),
  })

  // Attempt to read Company B stock using Company A token
  const response = await fetch(`${url}/stock?${query}`, {
    headers: {
      Authorization: `Bearer ${createToken(companyA.companyId, 1)}`,
    },
  })

  assert.equal(response.status, 404)

  const body = (await response.json()) as {
    error: string
  }

  assert.equal(body.error, 'stock not found')
})

// Test 4: Company A cannot create movement in Company B
test('Company A cannot create movement for Company B', async () => {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${createToken(companyA.companyId, 1)}`,
    },
    body: JSON.stringify({
      siteId: companyB.siteId,
      variantId: companyB.variantId,
      quantity: 5,
    }),
  })

  assert.equal(response.status, 404)
})

// Test 5: Movements are append-only
test('update and delete return an error', async () => {
  for (const method of ['PUT', 'PATCH', 'DELETE']) {
    const response = await fetch(`${url}/1`, {
      method,
    })

    assert.equal(response.status, 405)
  }
})