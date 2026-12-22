import 'dotenv/config'
import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { PrismaClient } from '@prisma/client'
import { purchaseOrderRouter } from './purchaseOrders.js'

test('part receipt saves and over-receipt is rejected', async () => {
  const prisma = new PrismaClient()
  const tag = `test-${Date.now()}`
  const company = await prisma.company.create({ data: { name: tag } })
  const site = await prisma.site.create({
    data: { name: tag, location: 'x', companyId: company.id },
  })
  const item = await prisma.item.create({
    data: { sku: tag, name: tag, unit: 'pcs', companyId: company.id, siteId: site.id },
  })
  const staff = await prisma.staff.create({
    data: { email: `${tag}@test.local`, passwordHash: 'x', companyId: company.id },
  })
  const order = await prisma.purchaseOrder.create({
    data: { companyId: company.id, siteId: site.id, itemId: item.id, orderedQty: 5 },
  })

  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => {
    Object.assign(req, { user: { id: staff.id } })
    next()
  })
  app.use('/po', purchaseOrderRouter(prisma))
  const server = app.listen(0)
  const { port } = server.address() as { port: number }
  const receive = (quantity: number) =>
    fetch(`http://localhost:${port}/po/${order.id}/receive`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantity }),
    })

  try {
    const part = await receive(3)
    assert.equal(part.status, 200)
    assert.equal(((await part.json()) as { openQty: number }).openQty, 2)

    const over = await receive(3)
    assert.equal(over.status, 409)
  } finally {
    server.close()
    await prisma.purchaseOrder.deleteMany({ where: { companyId: company.id } })
    await prisma.staff.delete({ where: { id: staff.id } })
    await prisma.company.delete({ where: { id: company.id } })
    await prisma.$disconnect()
  }
})