import 'dotenv/config'
import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { PrismaClient } from '@prisma/client'
import { transferRouter } from './transfers.js'

test('transfer goes draft -> dispatched -> received, illegal steps rejected', async () => {
  const prisma = new PrismaClient()
  const tag = `transfer-test-${Date.now()}`
  const company = await prisma.company.create({ data: { name: tag } })
  const newSite = (name: string) =>
    prisma.site.create({ data: { name, location: 'x', companyId: company.id } })
  const from = await newSite('from')
  const to = await newSite('to')
  const item = await prisma.item.create({
    data: { sku: tag, name: tag, unit: 'pcs', quantity: 10, companyId: company.id, siteId: from.id },
  })
  const staff = await prisma.staff.create({
    data: { email: `${tag}@test.local`, passwordHash: 'x', companyId: company.id },
  })

  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => {
    Object.assign(req, { user: { id: staff.id } })
    next()
  })
  app.use('/t', transferRouter(prisma))
  const server = app.listen(0)
  const { port } = server.address() as { port: number }
  const call = async (path: string, body?: unknown, method = 'POST') => {
    const res = await fetch(`http://localhost:${port}/t${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
    return { status: res.status, data: (await res.json()) as any }
  }
  const inTransit = async () => (await call('/in-transit', undefined, 'GET')).data.inTransit
  const stock = async (siteId: string) =>
    (await prisma.item.findFirst({ where: { siteId, sku: tag } }))?.quantity ?? 0

  try {
    const created = await call('', { itemId: item.id, toSiteId: to.id, quantity: 4 })
    assert.equal(created.status, 201)
    const id = created.data.id

    // never dispatched, so cannot be received
    assert.equal((await call(`/${id}/receive`)).status, 409)

    assert.equal((await call(`/${id}/dispatch`)).status, 200)
    assert.equal(await inTransit(), 4)
    assert.equal(await stock(from.id), 6)
    assert.equal((await call(`/${id}/dispatch`)).status, 409)

    assert.equal((await call(`/${id}/receive`)).status, 200)
    assert.equal(await inTransit(), 0)
    assert.equal(await stock(to.id), 4)
    assert.equal((await call(`/${id}/receive`)).status, 409)

    // more than available: rejected and stays draft
    const big = await call('', { itemId: item.id, toSiteId: to.id, quantity: 99 })
    assert.equal((await call(`/${big.data.id}/dispatch`)).status, 409)
    const after = await prisma.stockTransfer.findUnique({ where: { id: big.data.id } })
    assert.equal(after?.status, 'draft')
    assert.equal(await stock(from.id), 6)
  } finally {
    server.close()
    await prisma.stockTransfer.deleteMany({ where: { companyId: company.id } })
    await prisma.staff.delete({ where: { id: staff.id } })
    await prisma.company.delete({ where: { id: company.id } })
    await prisma.$disconnect()
  }
})
