import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const company = await prisma.company.upsert({
    where: { name: 'Kovai Build Mart' },
    update: {},
    create: { name: 'Kovai Build Mart' },
  })

  const site = await prisma.site.upsert({
    where: {
      companyId_name: {
        companyId: company.id,
        name: 'Main Yard',
      },
    },
    update: {},
    create: {
      name: 'Main Yard',
      location: 'Coimbatore',
      companyId: company.id,
    },
  })

  await prisma.site.upsert({
    where: { companyId_name: { companyId: company.id, name: 'City Depot' } },
    update: {},
    create: { name: 'City Depot', location: 'Coimbatore', companyId: company.id },
  })

  const staffEmail = (
    process.env.SEED_STAFF_EMAIL ?? 'staff@kovaibuildmart.com'
  )
    .trim()
    .toLowerCase()
  const staffPassword = process.env.SEED_STAFF_PASSWORD ?? 'StockRoom123!'
  const passwordHash = await bcrypt.hash(staffPassword, 12)

  await prisma.staff.upsert({
    where: { email: staffEmail },
    update: {
      passwordHash,
      role: 'STAFF',
      companyId: company.id,
    },
    create: {
      email: staffEmail,
      passwordHash,
      role: 'STAFF',
      companyId: company.id,
    },
  })

  const items = [
    {
      sku: 'CEM-OPC-001',
      name: 'OPC Cement',
      unit: 'bag',
      grade: '43 Grade',
      quantity: 120,
    },
    {
      sku: 'STEEL-TMT-012',
      name: 'TMT Steel Bar',
      unit: 'piece',
      grade: 'Fe 500D',
      quantity: 84,
    },
    {
      sku: 'BRICK-RED-006',
      name: 'Red Clay Brick',
      unit: 'piece',
      grade: 'Class A',
      quantity: 2500,
    },
  ]

  for (const item of items) {
    await prisma.item.upsert({
      where: { siteId_sku: { siteId: site.id, sku: item.sku } },
      update: {
        name: item.name,
        unit: item.unit,
        grade: item.grade,
        quantity: item.quantity,
        companyId: company.id,
        siteId: site.id,
      },
      create: {
        ...item,
        companyId: company.id,
        siteId: site.id,
      },
    })
  }

  console.log(`Seeded ${company.name} with staff ${staffEmail}`)
}

main()
  .catch((error: unknown) => {
    console.error('Seed failed', error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
