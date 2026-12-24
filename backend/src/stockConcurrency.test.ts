import 'dotenv/config'
import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import express from 'express'
import { PrismaClient } from '@prisma/client'
import { purchaseOrderRouter } from './purchaseOrders.js'

test('50 parallel entries: stock equals sum of movements', async () => {
  const prisma = new PrismaClient()
  const tag = `load-${Date.now()}`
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
    data: { companyId: company.id, siteId: site.id, itemId: item.id, orderedQty: 50 },
  })

  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => {
    Object.assign(req, { user: { id: staff.id } })
    next()
  })
  app.use('/po', purchaseOrderRouter(prisma))
  const server = app.listen(0)
  await once(server, 'listening')
  const { port } = server.address() as AddressInfo

  try {
    const responses = await Promise.all(
      Array.from({ length: 50 }, () =>
        fetch(`http://localhost:${port}/po/${order.id}/receive`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ quantity: 1 }),
        }),
      ),
    )
    assert.equal(responses.filter((r) => r.status === 200).length, 50)

    const stock = await prisma.item.findUniqueOrThrow({ where: { id: item.id } })
    const sum = await prisma.stockMovement.aggregate({
      where: { itemId: item.id },
      _sum: { quantity: true },
    })
    console.log('stock:', stock.quantity, 'sum of movements:', sum._sum.quantity)
    assert.equal(stock.quantity, 50)
    assert.equal(sum._sum.quantity, stock.quantity)
  } finally {
    server.close()
    await prisma.purchaseOrder.deleteMany({ where: { companyId: company.id } })
    await prisma.staff.delete({ where: { id: staff.id } })
    await prisma.company.delete({ where: { id: company.id } })
    await prisma.$disconnect()
  }
})