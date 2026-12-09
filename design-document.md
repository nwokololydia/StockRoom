
# Stock Control System
## Design Document – Release 1.0

### 1. Project Overview
The Stock Control System is developed for Kovai Build Mart to manage stock across multiple sites.

### 2. Technology Stack
- Frontend: React 18 with TypeScript
- Backend: Node.js 22 with TypeScript
- Database: PostgreSQL
- ORM: Prisma
- Cache: Redis
- Background Jobs: BullMQ
- Real-time Updates: Socket.io
- Deployment: Render

### 3. Company-Scoped Database Schema

1. Companies – Stores company information and separates each company's data.
2. Sites – Stores company-specific showrooms and stock yards.
3. Locations – Stores warehouse and rack locations within each site.
4. Staff – Stores user details, login credentials, roles and company access.
5. Items – Stores product names, categories, brands, units and conversion details.
6. Movements – Stores every stock transaction with quantity, type, reason, user and timestamp.

All company-related records will contain a company identifier (company_id). Database queries and server-side authorization will ensure that one company cannot access another company's records.

Each table will maintain proper relationships
using primary keys and foreign keys.

Company ID will be used to enforce
company-level data isolation.

### Table Relationships

- Companies: company_id (Primary Key)
- Sites: site_id (Primary Key), company_id (Foreign Key)
- Locations: location_id (Primary Key), site_id (Foreign Key), company_id (Foreign Key)
- Staff: staff_id (Primary Key), company_id (Foreign Key)
- Items: item_id (Primary Key), company_id (Foreign Key)
- Movements: movement_id (Primary Key), company_id (Foreign Key), item_id (Foreign Key), staff_id (Foreign Key)

### 4. Immutable Movement Ledger

The movement ledger records every stock change.

Examples:
- Stock Receipt
- Stock Issue
- Stock Transfer
- Stock Adjustment
- Stock Reversal

Movement records cannot be edited or deleted after creation.

If a transaction is incorrect, a reversal entry will be created with a reference to the original movement.

Each movement will record:
- Company ID
- Item ID
- Site ID
- Quantity
- Transaction Type
- Reason
- User ID
- Date and Time

All movement records will be append-only.

Additional Movement Details:
- From Location ID
- To Location ID
- Reference Movement ID
- Reversal Movement ID

Every movement will have a unique movement ID.


### 5. Stock Calculation

Current Stock = Total Received - Total Issued + Adjustments

Stock will be maintained in the item's base unit.

### 6. Security

- Each user will have an assigned role.
- Server-side authorization will enforce company and site access.
- Passwords will be stored securely using hashing.
- Company data will remain isolated.

### 7. Conclusion

This design ensures secure company-level data separation and a reliable, auditable stock movement history.
