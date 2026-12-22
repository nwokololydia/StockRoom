
import 'dotenv/config'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import express from 'express'
import bcrypt from 'bcryptjs'
import { PrismaClient } from '@prisma/client'
import { createAuthRouter } from './authRoutes.js'
import { createMovementsRouter } from './movements.js'

const prisma = new PrismaClient()

const app = express()
app.use(express.json())
app.use('/auth', createAuthRouter(prisma))
app.use('/movements', createMovementsRouter(prisma))

test('a user cannot read another company stock', async () => {
  const server = app.listen(0)
  const companyIds: number[] = []

  try {
    await new Promise<void>((resolve) => {
      server.once('listening', resolve)
    })

    const address = server.address()
    assert.ok(address && typeof address !== 'string')

    const baseUrl = `http://localhost:${address.port}`

    // Create Company A
    const companyA = await prisma.company.create({
      data: { name: 'ABC Steel Ltd' },
    })
    companyIds.push(companyA.id)

    // Create Company B
    const companyB = await prisma.company.create({
      data: { name: 'XYZ Steel Ltd' },
    })
    companyIds.push(companyB.id)

    // Create sites
    const siteA = await prisma.site.create({
      data: { name: 'Hyderabad A', companyId: companyA.id },
    })

    const siteB = await prisma.site.create({
      data: { name: 'Bangalore B', companyId: companyB.id },
    })

    // Create items
    const itemA = await prisma.item.create({
      data: { name: 'Steel A', companyId: companyA.id },
    })

    const itemB = await prisma.item.create({
      data: { name: 'Steel B', companyId: companyB.id },
    })

    // Create item variants
    const variantA = await prisma.itemVariant.create({
      data: {
        code: `TEST-A-${Date.now()}`,
        name: 'Steel Variant A',
        companyId: companyA.id,
        itemId: itemA.id,
      },
    })

    const variantB = await prisma.itemVariant.create({
      data: {
        code: `TEST-B-${Date.now()}`,
        name: 'Steel Variant B',
        companyId: companyB.id,
        itemId: itemB.id,
      },
    })

    // Add stock movements for both companies
    await prisma.movement.create({
      data: {
        companyId: companyA.id,
        siteId: siteA.id,
        variantId: variantA.id,
        quantity: 100,
        actor: 'test-user',
      },
    })

    await prisma.movement.create({
      data: {
        companyId: companyB.id,
        siteId: siteB.id,
        variantId: variantB.id,
        quantity: 200,
        actor: 'test-user',
      },
    })

    // Create a user belonging only to Company A
    const password = 'TestPassword123!'
    const passwordHash = await bcrypt.hash(password, 10)

    const email = `company-a-${Date.now()}@example.com`

    await prisma.user.create({
      data: {
        name: 'Company A User',
        email,
        passwordHash,
        companyId: companyA.id,
      },
    })

    // Log in as Company A user
    const loginResponse = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })

    assert.equal(loginResponse.status, 200)

    const loginBody = (await loginResponse.json()) as {
      token: string
    }

    assert.ok(loginBody.token)

    const headers = {
      Authorization: `Bearer ${loginBody.token}`,
    }

    // Company A user should read Company A stock
    const ownStockResponse = await fetch(
      `${baseUrl}/movements/stock?siteId=${siteA.id}&variantId=${variantA.id}`,
      { headers },
    )

    assert.equal(ownStockResponse.status, 200)

    const ownStock = (await ownStockResponse.json()) as {
      stockOnHand: number
    }

    assert.equal(ownStock.stockOnHand, 100)

    // Company A user must not read Company B stock
    const otherStockResponse = await fetch(
      `${baseUrl}/movements/stock?siteId=${siteB.id}&variantId=${variantB.id}&companyId=${companyB.id}`,
      { headers },
    )

    assert.equal(otherStockResponse.status, 404)

    console.log('Company isolation test passed!')
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error)
        else resolve()
      })
    })

    if (companyIds.length > 0) {
      await prisma.movement.deleteMany({
        where: { companyId: { in: companyIds } },
      })
      await prisma.user.deleteMany({
        where: { companyId: { in: companyIds } },
      })
      await prisma.itemVariant.deleteMany({
        where: { companyId: { in: companyIds } },
      })
      await prisma.item.deleteMany({
        where: { companyId: { in: companyIds } },
      })
      await prisma.site.deleteMany({
        where: { companyId: { in: companyIds } },
      })
      await prisma.company.deleteMany({
        where: { id: { in: companyIds } },
      })
    }

    await prisma.$disconnect()
  }
})