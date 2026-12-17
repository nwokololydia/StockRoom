import 'dotenv/config'
import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { after, before, test } from 'node:test'
import express from 'express'
import { PrismaClient } from '@prisma/client'
import { createMovementsRouter } from './movements.js'

const prisma = new PrismaClient()
const app = express()
app.use(express.json())
app.use('/movements', createMovementsRouter(prisma))

const server = app.listen(0)
let url = ''
let ids = { companyId: 0, siteId: 0, variantId: 0 }

before(async () => {
  url = `http://localhost:${(server.address() as AddressInfo).port}/movements`
  const company = await prisma.company.create({ data: { name: 'Test Company' } })
  const companyId = company.id
  const site = await prisma.site.create({ data: { name: 'Test Site', companyId } })
  const item = await prisma.item.create({ data: { name: 'Cement', companyId } })
  const variant = await prisma.itemVariant.create({
    data: { code: 'T1', name: '50kg bag', companyId, itemId: item.id },
  })
  ids = { companyId, siteId: site.id, variantId: variant.id }
})

after(async () => {
  server.close()
  await prisma.$disconnect()
})

const add = (quantity: number) =>
  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-actor': 'tester' },
    body: JSON.stringify({ ...ids, quantity }),
  })

test('stock on hand is the sum of movements', async () => {
  assert.equal((await add(10)).status, 201)
  assert.equal((await add(-3)).status, 201)

  const query = new URLSearchParams({
    companyId: String(ids.companyId),
    siteId: String(ids.siteId),
    variantId: String(ids.variantId),
  })
  const response = await fetch(`${url}/stock?${query}`)
  const body = (await response.json()) as { stockOnHand: number }
  assert.equal(body.stockOnHand, 7)
})

test('each movement stores actor and timestamp', async () => {
  const movement = (await (await add(1)).json()) as { actor: string; createdAt: string }
  assert.equal(movement.actor, 'tester')
  assert.ok(movement.createdAt)
})

test('update and delete return an error', async () => {
  for (const method of ['PUT', 'PATCH', 'DELETE']) {
    assert.equal((await fetch(`${url}/1`, { method })).status, 405)
  }
})