# StockRoom – Design Document

## 1. Project Overview

StockRoom is an inventory management system designed to manage organizations, items, stock movements, receiving, transfers and inventory counts.

## 2. Project Technology Stack

- Node.js 22
- React 18
- TypeScript
- PostgreSQL
- Redis
- Docker Compose

## 3. Project Scope

The Phase 1 modules include:

1. Organization Management
2. Item Master
3. Inventory Ledger
4. Receiving and Transfer
5. Stock Counts
6. Data Loader
7. Live Updates

## 4. Database Schema (Initial Proposal)

### Organization
- organization_id (Primary Key)
- organization_name
- created_at

### Item
- item_id (Primary Key)
- organization_id (Foreign Key)
- item_name
- sku
- created_at

### Inventory Ledger
- ledger_id (Primary Key)
- organization_id
- item_id
- transaction_type
- quantity
- reference_id
- created_at

### Stock Balance
- balance_id (Primary Key)
- item_id
- organization_id
- current_quantity
- updated_at

## 5. Immutable Moment Ledger

The inventory ledger will maintain a permanent history of stock transactions.

- Previous transactions must not be overwritten.
- Every stock movement must create a new ledger entry.
- Corrections should be recorded as new transactions.
- Each transaction should have a timestamp and reference ID.
- Stock balances should be calculated from recorded transactions.

## 6. Database and Infrastructure

- PostgreSQL: Primary database.
- Redis: Caching and live update support.
- Docker Compose: Local development environment.

## 7. Pending Client Confirmation

- Final company scope
- Complete database schema
- Stock movement rules
- Ledger transaction rules
- User roles and permissions

## 8. Approval

Status: Draft – Pending Team and Client Approval.