# LOGICVEDA TECHNOLOGIES
# STOCK CONTROL SYSTEM
## Design Document – Release 1.3 (Approved Data Model Alignment)

**Project:** StockRoom  
**Client:** Kovai Build Mart, Coimbatore  
**Prepared by:** LogicVeda Technologies – Project Team  
**Date:** 25 December 2026  
**Status:** Data model and ledger changes approved by the client on 25 December 2026; count approval tiers and open decisions pending  
**Reference BRD:** LV/DEL/BRD/2026-116, Version 1.0, issued 24 November 2026  
**Confidentiality:** For the project team and authorised client reviewers only.

---

## Document Control

| Version | Date | Description | Status |
|---|---|---|---|
| 1.0 | 01 December 2026 | Initial design baseline | Superseded |
| 1.1 | 11 December 2026 | Added client feedback for steel weighbridge receipt, piece-wise issue at standard weight, monthly rolling margin approval, tolerance proposal and site-wise reports | Superseded |
| 1.2 | 11 December 2026 | Consolidated design; added detailed database design, data relationships, integrity rules and clarified implementation controls | Superseded |
| 1.3 | 25 December 2026 | Restored the company-scoped data model and ledger rules of Sections 12A and 13A of Release 1.1, including item variants, conversion factors, offcut balances and linked entries | Data model and ledger changes approved 25 December 2026 |

## Contents

1. Project Overview  
2. Business Background and Problem Statement  
3. Project Objectives  
4. Scope of the System  
5. Users, Roles and Permissions  
6. Technology Architecture  
7. Database Design  
8. Functional Modules  
9. Item Master and Unit Conversion  
10. Receiving and Steel Weighbridge Process  
11. Inventory Issue and Steel Piece-wise Issue  
12. Weight Tolerance and Validation Rules  
13. Transfers and Yard Transfer Note  
14. Inventory Ledger, Counts and Adjustments  
15. Cutting, Offcuts and Stock Grading  
16. Seconds and Scrap Statement  
17. Monthly Rolling Margin Write-off and Approval  
18. Data Migration, Security and Backup  
19. Reports, Acceptance Criteria and Open Decisions  

Appendix A – Key Business Rules Reference  
Appendix B – Important API Contracts  
Appendix C – Client Approval  

---

## 1. Project Overview

StockRoom is a web-based stock control system for Kovai Build Mart. It is intended to provide a consolidated view of inventory across three showrooms and two stock yards while preserving site-level permissions and a complete transaction history.

The system will manage item master data, units and conversions, purchase orders, receipts, steel weighbridge details, stock issues, transfers, physical counts, adjustments, cutting, offcuts, seconds and scrap. It will also provide the required printed documents: Yard Transfer Note and Seconds and Scrap Statement.

The system will use a central application and PostgreSQL database. All stock-changing activities will be recorded as traceable transactions so that the organisation can review what changed, where it changed, when it changed and which authorised user performed the activity.

## 2. Business Background and Problem Statement

Kovai Build Mart operates showrooms at Gandhipuram, Saibaba Colony and Singanallur, and stock yards at Ukkadam and Kalapatti. The current process uses an accounting package and separate yard spreadsheets.

Differences can arise from inconsistent units, unrecorded offcuts, unrecorded damaged stock and manual stock adjustments. Steel inventory also requires control in both pieces and weight. A stock balance shown in only one measure may not be sufficient for operational control.

The design therefore treats every stock change as a traceable transaction. Quantities must remain consistent when users work in pieces, bundles, kilograms, metres, boxes or other configured units. The system must retain source values and conversion references rather than silently changing or guessing quantities.

## 3. Project Objectives

The objectives of StockRoom are to:

1. Provide one consolidated stock view for all five sites.
2. Allow authorised users to receive, transfer and issue stock using configured units while preserving base-unit accuracy.
3. Record who performed each stock transaction, the site, time, quantity, transaction type and reason.
4. Maintain steel stock in both pieces and weight, including weighbridge receipt details and piece-wise issue at approved standard weight.
5. Record usable offcuts, seconds and scrap separately so that non-good stock is not available for ordinary showroom issue.
6. Load the supplied 6,512-row item file with a row-level migration report and without duplicate records on repeat loading.
7. Provide site-wise stock and operational reports, including the Yard Transfer Note and Seconds and Scrap Statement.
8. Maintain an auditable history of receipts, issues, transfers, counts, adjustments and stock regrading.

## 4. Scope of the System

### 4.1 Included in Release 1.0

The following functions are included in the agreed Release 1.0 scope:

- Site and user administration.
- Item master and unit conversions.
- Purchase orders.
- Receiving and weighbridge data entry.
- Inter-site stock transfers.
- Stock requests.
- Stock counts and approved adjustments.
- Cutting and offcut recording.
- Stock grading.
- Seconds and scrap reports.
- One-time item and opening-stock migration.
- Backup and restore demonstration.

### 4.2 Excluded from Release 1.0

The following functions are excluded:

- Customer order management.
- Billing.
- Customer credit.
- Truck scheduling.
- Delivery charges.
- Supplier payments.
- Direct integration with the third-party weighbridge.

Delivery slip references may be entered manually when stock is issued. The weighbridge slip values are entered manually from the external slip.

## 5. Users, Roles and Permissions

Each person will have an individual login, one assigned role and access to one or more assigned sites. Users may view stock across all sites only where their role and company permissions allow it; they may perform actions only at their authorised sites. Server-side authorisation is mandatory.

### 5.1 Proposed Roles

| Role | Main responsibilities |
|---|---|
| Administrator | Manage system configuration, users, roles, sites and higher-level approvals |
| Yard Supervisor | Manage authorised yard operations, receipts, dispatches, counts and relevant approvals |
| Purchase | Manage suppliers, purchase orders, receipt review and purchase-related reports |
| Showroom Manager | Manage authorised showroom operations and permitted stock-count approvals |
| Showroom Staff | Perform permitted day-to-day stock operations at assigned sites |
| Read-only Viewer | View permitted records and reports without changing data |

### 5.2 Permission Rules

- Every user must have an individual account.
- A user must be assigned to a company and one or more permitted sites.
- The backend must verify the user's role, company and site permissions for every protected operation.
- Hiding a button in the frontend is not an access-control mechanism.
- Inactive users must not be allowed to log in.
- Approval actions must record the approving user and approval timestamp.
- A user must not approve an action where the configured separation-of-duties rule prohibits self-approval.

## 6. Technology Architecture

### 6.1 Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 18 with TypeScript |
| Backend | Node.js 22 with TypeScript |
| API framework | Express or NestJS; final framework selection is an implementation decision |
| Database | PostgreSQL |
| ORM and migrations | Prisma |
| Cache | Redis |
| Background jobs | BullMQ |
| Real-time updates | Socket.io |
| Containerisation | Docker and Docker Compose |
| CI | GitHub Actions |
| Hosting target | Render |

### 6.2 Logical Architecture

The application is organised into the following logical layers:

1. **Browser client:** Provides screens for users, stock operations, approvals and reports.
2. **API/service layer:** Authenticates requests, validates permissions, applies business rules and coordinates database transactions.
3. **Relational database:** Stores master data, operational records, stock movements, ledger entries and balances.
4. **Background job queue:** Supports longer-running work such as imports and report generation where required.
5. **Real-time notification channel:** Notifies authorised clients about relevant changes.

The API validates permissions and business rules before any transaction is committed. The database remains the authoritative store for committed stock transactions.

## 7. Database Design

### 7.1 Database Design Principles

PostgreSQL will be the primary relational database. The database will support the five operating sites of Kovai Build Mart and the company/site access model described in this document.

The design follows these principles:

- Every business record must have a stable primary key.
- Related records must be connected using foreign keys.
- Company-owned records must carry a `company_id` so that company boundaries can be enforced. Locations are the exception: their company is derived from the parent site.
- Site-specific stock records must identify the relevant site and, where applicable, storage location.
- Quantities must be stored in a consistent base unit with sufficient precision; display rounding must not change stored values.
- Steel stock must preserve both piece count and weight where those measures apply.
- Stock changes must be recorded as traceable transactions.
- Posted inventory ledger entries must not be edited or deleted; corrections must be represented by reversing or correcting transactions.
- Database constraints and backend validation must work together. Frontend validation alone is insufficient.

**Implementation note:** The table names and fields below are the proposed logical design. Exact Prisma model names, optionality, indexes and migration details must be finalised during implementation and verified against the approved business rules.

### 7.2 Company and Site Master Data

#### 7.2.1 Companies

Stores registered company information and provides the company boundary for company-owned records.

| Field | Purpose |
|---|---|
| `company_id` | Primary key |
| `company_code` | Unique company identification code |
| `company_name` | Registered/display name |
| `address` | Company address |
| `contact_number` | Contact number |
| `email` | Company email address |
| `status` | Active or inactive |
| `created_at` | Creation timestamp |
| `updated_at` | Last update timestamp |

Kovai Build Mart will be registered as the first company. A unique company code must be enforced.

#### 7.2.2 Sites

Stores showrooms and stock yards.

| Field | Purpose |
|---|---|
| `site_id` | Primary key |
| `company_id` | Foreign key to Companies |
| `site_code` | Company-unique site code |
| `site_name` | Site name |
| `site_type` | Showroom or stock yard |
| `address` | Site address |
| `status` | Active or inactive |
| `created_at`, `updated_at` | Audit timestamps |

Initial sites:

- Gandhipuram – Showroom
- Saibaba Colony – Showroom
- Singanallur – Showroom
- Ukkadam – Stock Yard
- Kalapatti – Stock Yard

A site must belong to one company. The combination of `company_id` and `site_code` must be unique, and so must the combination of `company_id` and `site_name`.

#### 7.2.3 Locations

Stores internal storage areas such as yards, racks or bays. Every site has at least one location, so that each stock movement can record one.

| Field | Purpose |
|---|---|
| `location_id` | Primary key |
| `site_id` | Site containing the location; the company is derived from the site |
| `location_name` | Location name, unique within the site |
| `status` | Active or inactive |

### 7.3 Users and Access Tables

#### 7.3.1 Staff / Users

Stores individual user accounts and role assignments.

| Field | Purpose |
|---|---|
| `staff_id` | Primary key |
| `company_id` | User's company |
| `full_name` | User's name |
| `email` / `username` | Login identifier; uniqueness rule to be finalised |
| `password_hash` | Secure one-way password hash |
| `role_id` | Assigned role |
| `status` | Active or inactive |
| `created_at`, `updated_at` | Audit timestamps |

Plain-text passwords must never be stored.

#### 7.3.2 Roles

Stores the role definitions used by the permission system.

| Field | Purpose |
|---|---|
| `role_id` | Primary key |
| `company_id` | Owning company |
| `role_name` | Role name |
| `description` | Role description |

The role name must be unique within a company.

#### 7.3.3 Staff Site Access

Maps users to the sites they are authorised to access.

| Field | Purpose |
|---|---|
| `staff_site_access_id` | Primary key |
| `company_id` | Company boundary |
| `staff_id` | User reference |
| `site_id` | Permitted site |
| `created_at` | Assignment timestamp |

A unique constraint should prevent duplicate active assignments for the same user and site.

### 7.4 Item and Unit Master Tables

#### 7.4.1 Items

Stores product/item master information.

| Field | Purpose |
|---|---|
| `item_id` | Primary key |
| `company_id` | Owning company |
| `item_name` | Item description |
| `category` | Item category |
| `hsn_code` | HSN code, where applicable |
| `base_unit_id` | Base unit reference |
| `standard_length` | Standard length where applicable |
| `status` | Active or inactive |
| `created_at`, `updated_at` | Audit timestamps |

A discontinued item remains available in historical records but cannot be selected for routine new transactions.

#### 7.4.1A Item Variants

Stores the specific stock-keeping form of an item, such as a brand and diameter. Stock is held and moved by variant.

| Field | Purpose |
|---|---|
| `variant_id` | Primary key |
| `company_id` | Owning company |
| `item_id` | Parent item, which must belong to the same company |
| `variant_code` | Code, unique within a company |
| `variant_name` | Variant description |
| `brand` | Brand |
| `grade_size` | Grade, diameter or size as applicable |
| `pieces_per_bundle` | Configured pieces per bundle, where applicable |

#### 7.4.2 Units of Measure

Stores unit definitions such as piece, kilogram, metre, bundle and box.

| Field | Purpose |
|---|---|
| `unit_id` | Primary key |
| `unit_code` | Unique unit code |
| `unit_name` | Unit description |
| `precision` | Permitted decimal precision |

#### 7.4.3 Item Unit Conversions

Stores conversion factors specific to an item variant.

| Field | Purpose |
|---|---|
| `conversion_id` | Primary key |
| `company_id` | Company boundary |
| `variant_id` | Item variant reference |
| `from_unit_id` | Source unit |
| `to_unit_id` | Target unit |
| `conversion_factor` | Approved conversion factor |
| `effective_from` | Start date |
| `effective_to` | End date, where applicable |
| `approved_by` | Approving user reference, where required |

Conversion direction must be explicit. The system must not infer a conversion direction from an abbreviation or item description.

#### 7.4.4 Steel Standard Weights

Stores approved standard weight references used for piece-wise steel issue.

| Field | Purpose |
|---|---|
| `steel_weight_id` | Primary key |
| `company_id` | Company boundary |
| `variant_id` | Item variant reference |
| `brand` | Brand reference/value |
| `diameter` | Diameter |
| `weight_per_metre` | Approved standard weight per metre |
| `effective_from` | Effective date |
| `effective_to` | End date, where applicable |
| `approved_by` | Approving user |

The Purchase Manager must supply/approve standard weight per metre by brand and diameter. The system must not invent missing standard weights.

### 7.5 Supplier and Purchase Tables

#### 7.5.1 Suppliers

Stores supplier details for each company.

| Field | Purpose |
|---|---|
| `supplier_id` | Primary key |
| `company_id` | Owning company |
| `supplier_code` | Company-unique supplier code |
| `supplier_name` | Supplier name |
| `contact_number` | Contact number |
| `email` | Email |
| `address` | Address |
| `status` | Active or inactive |

#### 7.5.2 Purchase Orders

Stores purchase order header information.

| Field | Purpose |
|---|---|
| `purchase_order_id` | Primary key |
| `company_id` | Company boundary |
| `po_number` | Company-unique PO number |
| `supplier_id` | Supplier reference |
| `receiving_site_id` | Intended receiving site |
| `order_date` | PO date |
| `status` | Draft, approved, partially received, completed or cancelled |
| `created_by` | User reference |
| `approved_by` | Approver reference, where applicable |

#### 7.5.3 Purchase Order Items

Stores individual item lines.

| Field | Purpose |
|---|---|
| `po_item_id` | Primary key |
| `company_id` | Company boundary |
| `purchase_order_id` | PO reference |
| `variant_id` | Item variant reference |
| `ordered_quantity` | Ordered quantity |
| `unit_id` | Ordered unit |
| `agreed_rate` | Agreed rate, where maintained |
| `status` | Line status |

Cumulative accepted receipt quantity must not exceed the approved ordered quantity.

### 7.6 Receipt and Weighbridge Tables

#### 7.6.1 Receipts

Stores goods receipt header information.

| Field | Purpose |
|---|---|
| `receipt_id` | Primary key |
| `company_id` | Company boundary |
| `receipt_number` | Company-unique receipt number |
| `purchase_order_id` | Purchase order reference |
| `site_id` | Receiving site |
| `receipt_date` | Receipt date/time |
| `weighbridge_slip_number` | External slip reference |
| `gross_weight` | Gross weight |
| `tare_weight` | Tare weight |
| `net_weight` | Gross less tare |
| `invoice_weight` | Supplier invoice weight |
| `variance_percent` | Calculated variance |
| `received_by` | Receiving user |
| `status` | Draft, submitted, flagged, approved or posted as configured |

The external weighbridge is not integrated in this release. Values are entered manually from the slip.

#### 7.6.2 Receipt Items

Stores item-wise quantities received against a receipt and PO line.

| Field | Purpose |
|---|---|
| `receipt_item_id` | Primary key |
| `company_id` | Company boundary |
| `receipt_id` | Receipt reference |
| `po_item_id` | Purchase order line reference |
| `variant_id` | Item variant reference |
| `received_quantity` | Received quantity |
| `unit_id` | Received unit |
| `piece_count` | Piece count, for applicable steel items |
| `received_weight` | Weight, for applicable items |
| `unit_cost` | Receipt-level cost, where available |

Partial deliveries are allowed. The system must preserve both piece count and net weight for steel receipts where both measures apply.

### 7.7 Inventory Transaction Tables

#### 7.7.1 Movements

Stores the business transaction header for every stock-changing event.

| Field | Purpose |
|---|---|
| `movement_id` | Primary key |
| `company_id` | Company boundary |
| `movement_number` | Unique transaction number |
| `movement_type` | Receipt, issue, transfer, adjustment, count, cutting or regrading |
| `site_id` | Relevant site |
| `reference_type` | Source document type |
| `reference_id` | Source document identifier |
| `reason` | Reason, where required |
| `performed_by` | User reference |
| `created_at` | Transaction timestamp |
| `status` | Draft, pending approval, posted, reversed or cancelled as applicable |

#### 7.7.2 Movement Lines

Stores item-level quantities for each movement.

| Field | Purpose |
|---|---|
| `movement_line_id` | Primary key |
| `company_id` | Company boundary |
| `movement_id` | Movement header reference |
| `variant_id` | Item variant reference |
| `location_id` | Location of the stock |
| `quantity` | Transaction quantity |
| `unit_id` | Transaction unit |
| `conversion_factor` | Conversion factor used for this line |
| `base_quantity` | Quantity in the base unit, to 3 decimal places |
| `length` | Piece or offcut length, where applicable |
| `piece_count` | Piece count, where applicable |
| `weight` | Weight, where applicable |
| `unit_cost` | Cost reference, where applicable |

#### 7.7.3 Inventory Ledger

Maintains the permanent history of posted stock changes.

| Field | Purpose |
|---|---|
| `ledger_id` | Primary key |
| `company_id` | Company boundary |
| `movement_id` | Source movement |
| `movement_line_id` | Source movement line |
| `variant_id` | Item variant reference |
| `site_id` | Site |
| `location_id` | Location, where applicable |
| `stock_grade` | Good, seconds or scrap |
| `quantity_in` | Quantity received |
| `quantity_out` | Quantity issued |
| `base_unit_id` | Base unit |
| `piece_count_in/out` | Piece movement where applicable |
| `weight_in/out` | Weight movement where applicable |
| `length` | Offcut length, where applicable |
| `linked_ledger_id` | Paired entry for cutting and regrading |
| `created_at` | Posting timestamp |

Posted ledger entries are append-only. Corrections are recorded by reversing/correcting entries, not by editing or deleting historical entries.

#### 7.7.4 Stock Balances

Stores the current calculated balance for efficient stock display.

| Field | Purpose |
|---|---|
| `stock_balance_id` | Primary key |
| `company_id` | Company boundary |
| `variant_id` | Item variant reference |
| `site_id` | Site |
| `location_id` | Location, where applicable |
| `stock_grade` | Good, seconds or scrap |
| `quantity_on_hand` | Current base-unit quantity |
| `piece_count` | Current piece count, where applicable |
| `weight` | Current weight, where applicable |
| `length` | Offcut length, where applicable |
| `updated_at` | Last update timestamp |

The Inventory Ledger is the transaction history. Stock Balances are maintained from posted transactions and must be reconcilable to the ledger.

### 7.8 Transfer Tables

#### 7.8.1 Transfers

Stores transfer header details.

| Field | Purpose |
|---|---|
| `transfer_id` | Primary key |
| `company_id` | Company boundary |
| `transfer_number` | Unique transfer number |
| `source_site_id` | Dispatch site |
| `destination_site_id` | Receiving site |
| `transfer_date` | Transfer date |
| `truck_number` | Vehicle number |
| `driver_name` | Driver |
| `dispatched_by` | Dispatch user |
| `received_by` | Receiving user |
| `status` | Draft, dispatched, in transit, partially received, received or closed |

#### 7.8.2 Transfer Items

Stores item lines and dispatch/receipt quantities.

| Field | Purpose |
|---|---|
| `transfer_item_id` | Primary key |
| `company_id` | Company boundary |
| `transfer_id` | Transfer reference |
| `variant_id` | Item variant reference |
| `unit_id` | Unit |
| `dispatch_quantity` | Quantity dispatched |
| `received_quantity` | Actual quantity received |
| `dispatch_piece_count` | Steel pieces dispatched |
| `received_piece_count` | Steel pieces received |
| `dispatch_weight` | Weight dispatched |
| `received_weight` | Weight received |
| `variance_reason` | Reason for variance/shortfall |

During transit, stock is shown as in transit and is not available at either site. A transfer must not be received more than once.

### 7.9 Counts, Adjustments, Cutting and Regrading Tables

The following logical records are required. Exact field-level design may be refined during implementation without changing the business rules in this document.

| Logical table | Main purpose | Key references |
|---|---|---|
| Stock Counts | Count header, site, date and status | Company, site, created by |
| Stock Count Lines | Physical quantity by item variant and location | Count, item variant, location, unit |
| Adjustments | Approved stock correction and reason | Company, movement, user, approver |
| Cutting Records | Source bar/pipe, cut pieces and remaining length | Company, item variant, site, user |
| Offcuts | Reusable remaining length and storage location | Company, item variant, site, location, source cutting record |
| Stock Regrading | Good-to-seconds/scrap regrading | Company, item variant, site, user, approver |
| Approval Records | Approval decision, approver, timestamp and comments | Company, source record, approver |

A physical count must not display the system quantity to the person entering a blind count. A count difference becomes an adjustment only after the required approval.

### 7.10 Core Relationships

The principal relationships are:

- One Item has one or more Item Variants, all belonging to the same company.
- One Company has many Sites, Staff members, Items and Suppliers.
- One Site has many Locations.
- One Staff member may have access to one or more Sites through Staff Site Access.
- One Item has one configured base unit; each Item Variant may have multiple unit conversions.
- One Supplier may have many Purchase Orders.
- One Purchase Order has many Purchase Order Items.
- One Purchase Order may have multiple Receipts for partial deliveries.
- One Receipt has many Receipt Items.
- One Movement has one or more Movement Lines.
- One posted Movement Line may create one or more Inventory Ledger entries as required by the transaction design.
- Stock Balances are maintained by company, item variant, site, location and grade, and by length for offcuts.
- One Transfer has many Transfer Items.
- One Stock Count has many Stock Count Lines.
- Cutting records may create reusable Offcuts or classify short remnants as Scrap.
- Approval Records identify the approver and decision for controlled actions.

### 7.11 Primary Keys, Foreign Keys and Company Consistency

All tables must have primary keys. Foreign keys must enforce references to valid parent records.

For company-owned records, company consistency must also be enforced. Where appropriate, the implementation should use composite unique keys and composite foreign keys such as `(company_id, site_id)` so a record cannot reference a site belonging to another company.

Examples:

- A location belongs to the company of its parent site.
- An item variant's company must match its parent item's company.
- A purchase order's supplier and receiving site must belong to the same company as the purchase order.
- A movement's item and site must belong to the movement's company.
- A transfer's source and destination sites must belong to the transfer's company.
- A receipt item must reference a receipt and PO line belonging to the same company.

### 7.12 Constraints, Indexes and Transactions

The database and backend will enforce:

- Primary key and foreign key constraints.
- Unique constraints for company codes, site codes within a company, variant codes within a company, site names within a company, location names within a site, role names within a company and document numbers within a company.
- NOT NULL constraints for mandatory fields.
- CHECK constraints for valid non-negative quantities where negative values are not valid business inputs, permitted statuses and valid weight relationships.
- Indexes on `company_id`, `variant_id`, `site_id`, transaction dates and frequently searched document references.
- Database transactions for receipts, issues, transfers, counts and adjustments.
- Concurrency controls so simultaneous issues cannot create negative stock or lose accepted updates.

A transaction must either complete all required database changes or roll back. Stock must not be partially updated if a related ledger or balance operation fails.

### 7.13 Company and Site Data Isolation

Every company-scoped query must be restricted using the authenticated user's `company_id`. Site-specific operations must additionally validate the user's assigned site access.

The backend must validate ownership and permissions for every request. A request for another company's record must return `404 Not Found` as specified by the security approach. Company isolation must not depend only on frontend restrictions.

## 8. Functional Modules

### 8.1 Organisation and Site Management

Manage company, yards, showrooms, site status and user-to-site assignments.

### 8.2 User and Role Management

Support Administrator, Yard Supervisor, Purchase, Showroom Manager, Showroom Staff and Read-only Viewer roles, subject to configured permissions.

### 8.3 Item Master

Maintain item name, category, brand, grade/size, HSN code, base unit, alternate units, conversion factors and standard steel weight references.

### 8.4 Purchase Orders and Receiving

Create purchase order lines and accept one or more partial deliveries without exceeding ordered quantity.

### 8.5 Inventory Ledger

Maintain append-only stock movements with balances by item and site.

### 8.6 Transfers

Support dispatch, in-transit visibility and destination receipt with actual received quantity.

### 8.7 Counts and Adjustments

Support blind count entry, review, approval and reason-coded adjustment.

### 8.8 Cutting and Grading

Record cut pieces, offcuts, seconds and scrap handling.

### 8.9 Reports

Provide stock by site, stock card, transfer note, seconds/scrap statement, migration report and audit trail.

## 9. Item Master and Unit Conversion

Each item has one base unit. Alternate units are configured with a directionally explicit conversion factor. Stock is stored in the base unit to three decimal places; converted quantities may be displayed rounded but must not be stored rounded.

Steel items must maintain both piece count and weight. The approved standard weight per metre is to be supplied by the Purchase Manager by brand and diameter.

For a piece-wise steel issue, the system calculates issue weight using the approved standard weight, configured length and piece count. The approved master data, not a guessed generic value, controls the calculation.

Standard lengths are 12 m for TMT bars and 6 m for pipes unless the item master specifies otherwise. A discontinued item remains in history and cannot be newly selected for routine transactions.

## 10. Receiving and Steel Weighbridge Process

Receiving is performed against an approved purchase order. Partial deliveries are allowed, but cumulative received quantity must not exceed the ordered quantity.

For goods received by weight, the user records:

- Weighbridge slip number.
- Gross weight.
- Tare weight.
- Net weight.
- Invoice weight.

Net weight is the quantity taken into stock. The system records invoice weight separately for comparison.

For steel received by bundle/weight, the receiving record also captures piece count. The system stores both received piece count and net weight so the ledger can preserve both measures.

The weighbridge is external and is not integrated in this release. Values are entered manually from the slip. The slip reference and receiving user are retained for audit.

## 11. Inventory Issue and Steel Piece-wise Issue

An issue reduces stock against a manually entered delivery slip number. Customer billing and order management remain outside this release.

For steel issued by piece, the system uses the approved standard weight per metre, item length and piece count to calculate the stock weight reduction. The transaction records the number of pieces, applicable standard weight reference and calculated weight.

Where issue is requested by kilogram, the entered weight is reduced from the weight balance and the corresponding piece balance must be handled according to the agreed conversion/stock-control rule. If a reliable piece equivalent cannot be determined, the transaction must request the required piece data or be held for authorised resolution. The system must not silently invent a piece count.

Stock cannot become negative. Concurrent issues must be protected by database transactions, locking or equivalent concurrency control so accepted entries are not lost.

## 12. Weight Tolerance and Validation Rules

The receipt tolerance is 0.5% of invoice weight, as stated in the BRD business rules and agreed on 23 November 2026. If the difference between net weighbridge weight and invoice weight exceeds 0.5%, the system flags the receipt for the Purchase Manager.

**Calculation:**

`Variance percentage = (|net received weight − invoice weight| / invoice weight) × 100`

The system must retain the original invoice weight, gross weight, tare weight, net weight and calculated variance.

Example: for an invoice weight of 1,000 kg, the 0.5% tolerance equals 5 kg. A variance above 5 kg is flagged; the system does not silently alter the entered values.

**Transfer rule:** A steel truck-transfer weight difference above 0.5% between dispatch and destination receipt requires a Yard Supervisor note before the transfer can be closed.

This revision uses the BRD-approved 0.5% receipt tolerance. If the client intends a separate tolerance for piece-wise issue or another steel process, that separate value remains to be confirmed.

## 13. Transfers and Yard Transfer Note

Transfers follow two stages: dispatch by the sending site and receipt by the destination site. While the truck is travelling, the quantity is shown as in transit and is not available at either site.

The destination records the actual quantity received. A shortfall requires a reason and remains visible until resolved. A transfer cannot be received more than once.

The A4 Yard Transfer Note includes:

- Note number and date.
- From site and to site.
- Truck number and driver.
- Item, unit and quantity.
- Steel piece count and steel weight.
- Weighbridge slip number where weighed.
- Loaded-by details.
- Receiver signature space.

Piece count and weight are mandatory for steel transfer lines. Non-steel lines use the applicable item unit.

## 14. Inventory Ledger, Counts and Adjustments

Every stock change is represented by an immutable transaction. A transaction records item, site, quantity, unit, transaction type, reason, user and timestamp. Corrections are made through reversing/correcting entries; existing ledger entries are not edited or deleted.

Counts can be performed by rack, bay or item group. The person entering the physical count must not see the system quantity during count entry. Sales should continue during a count where operationally possible.

A count difference becomes an adjustment only after approval and a reason is recorded.

- A difference up to 0.5% of expected quantity may be approved by a Showroom Manager or Yard Supervisor.
- A larger difference requires an Administrator.

Adjustment reasons are selected from: breakage, wastage in cutting, miscount, found, sample, theft suspected or other. Selecting Other requires a note.

### 14A. Unit Conversion, Offcuts and Grades in the Ledger

- Each movement stores the entered quantity, entered unit, conversion factor used, and quantity in the base unit (3 decimals). Balances are summed only in the base unit.
- Steel movements also store piece count and weight (pieces x length x approved standard weight per metre). Bundles are converted to pieces using the configured pieces per bundle.
- A kg issue without a reliable piece equivalent is held for authorised resolution.
- Balances are kept by item variant, site and grade (good, seconds, scrap), and by length for offcuts.
- Cutting posts linked entries: the original bar goes out, the issued length is recorded, and the remainder comes in as its own offcut stock with length and yard location.
- A remainder below 1 m (TMT) or 0.5 m (pipes) is posted as scrap.
- Damaged stock is regraded with two linked entries: out of good, into seconds or scrap, with a reason and approval where required.
- Example: a 12 m bar cut for 9 m leaves a 3 m good offcut. Cut for 11.5 m, the 0.5 m remainder is scrap.
- A variant's brand, grade/size and pieces per bundle cannot be changed once it has stock movements; a new variant is created instead.

## 15. Cutting, Offcuts and Stock Grading

Cutting a bar or pipe records the pieces issued and the remaining offcut length. An offcut is stock with item, length and yard location, and can be searched by minimum required length.

Minimum usable offcut:

- TMT bars: 1 m.
- Pipes: 0.5 m.

A shorter remainder is automatically classified as scrap. Standard length is 12 m for TMT bars and 6 m for pipes unless the item master says otherwise.

Stock grade is good, seconds or scrap. Only good stock is available to showrooms. Seconds are valued at 50% of cost and scrap at nil until Accounts decides otherwise. Cost is retained per receipt.

Regrading from good to seconds or scrap requires a reason. Regrading more than 20 boxes, 100 kg or Rs. 10,000 at cost in one entry requires Administrator approval.

## 16. Seconds and Scrap Statement

The system generates a site-wise Seconds and Scrap Statement for Accounts and the auditor.

The report includes:

- Site.
- Category and item.
- Grade.
- Quantity and unit.
- Cost value.
- Reason.
- Approved by.
- Totals by site.

The report must allow a selected reporting date/period and show seconds and scrap separately. It must not present seconds or scrap as available good stock to a showroom.

Valuation follows the BRD rule: seconds at 50% of cost and scrap at nil until Accounts provides a revised decision. The report should retain receipt-level cost traceability.

## 17. Monthly Rolling Margin Write-off and Approval

Client feedback requests a monthly rolling margin write-off with Mr. Narayanan's approval. This revision includes a controlled approval workflow but does not invent a margin percentage, calculation formula, threshold or accounting treatment because these values are not stated in the BRD or client feedback.

### 17.1 Proposed Workflow

1. The system prepares a monthly review summary using the agreed steel stock/weight records.
2. An authorised Purchase/Accounts user reviews the proposed variance/write-off.
3. The proposal is submitted to Mr. Narayanan (Purchase Manager) for approval.
4. Only after approval does the system post a separate, traceable adjustment/write-off entry.
5. The ledger retains period, supporting calculation, reason, approver, approval timestamp and reference.

### 17.2 Pending Configuration

Until the client confirms the calculation basis, eligible stock categories, rounding method and approval threshold, the system must keep this function as a draft/pending-configuration process and must not automatically write off stock.

## 18. Data Migration, Security and Backup

### 18.1 Data Migration

The supplied Excel file contains 6,512 rows and opening quantities for five sites. Each row must be reported as one of:

- Loaded as-is.
- Loaded with a documented correction.
- Excluded with a reason.

Re-running the same import must not create duplicates.

Data-cleaning rules must address:

- Inconsistent category names.
- Brand spelling variations.
- UOM abbreviations.
- Unclear conversion direction.
- Missing HSN codes.
- Blank/zero rates.
- Negative quantities.
- Yard quantities whose units may be kilograms or bundles.

A quantity with an unverified unit must not be loaded as reliable stock until resolved.

### 18.2 Security

- Each company's records are isolated.
- A request for another company's record returns not found.
- Passwords are stored using a secure one-way password hash.
- Access checks are enforced by the server, not only by the user interface.
- Users are assigned roles and authorised sites.
- Sensitive configuration and approval actions are restricted to authorised roles.
- Audit information is retained for important business transactions.

### 18.3 Backup and Recovery

Backups and restoration procedures will be implemented. A database restoration test must be demonstrated before release. Backup frequency, retention period, recovery point objective and recovery time objective must be agreed and documented as deployment/operations settings.

### 18.4 Operational Assumptions

The system uses one currency and one time zone. It is designed for up to 60 concurrent users. Load and concurrency testing must verify this target before release.

## 19. Reports, Acceptance Criteria and Open Decisions

### 19.1 Required Reports

1. Stock by item and site, including in-transit quantity.
2. Item/site stock card.
3. Yard Transfer Note.
4. Seconds and Scrap Statement by site.
5. Count and adjustment history.
6. Steel receipt variance report.
7. Monthly rolling margin approval register.
8. Data-load row report.

### 19.2 Acceptance Criteria

The release acceptance tests include:

1. Company data isolation is enforced.
2. Seconds and scrap are never available as showroom good stock.
3. Fifty simultaneous entries on one item preserve correct stock.
4. Receipt of 2 tonnes of 12 mm bar followed by issue by piece and kilogram and cutting three bars leaves piece and weight balances in agreement with offcuts retained.
5. Over-receipt is rejected.
6. A transfer cannot be received twice.
7. Repeat item-file loading produces the same result and a row report totalling 6,512.
8. The seconds/scrap statement matches a hand count.
9. Large count differences cannot be approved by a showroom manager.
10. Backup restoration is demonstrated.

### 19.3 Client Review Comments Incorporated

Sections 17 and 18 of the prior revision were stated to be acceptable. The Yard Transfer Note must show piece count and weight, and the Seconds/Scrap Statement must be available by site. Steel receipt weighbridge weight, piece-wise issue at standard weight and monthly rolling margin write-off with Mr. Narayanan's approval have been added to the design.

### 19.4 Open Decisions Requiring Written Client Confirmation

The following decisions remain open and must be confirmed before the related automatic calculation or write-off is enabled:

a. Standard weight per metre by brand and diameter, and whether actual or standard weight governs where they differ.  
b. How steel transfer weight is confirmed at a site without a weighbridge.  
c. The monthly rolling margin formula, eligible transactions, period cut-off and accounting treatment.  
d. Whether a tolerance separate from the 0.5% receipt tolerance is required for piece-wise issue.  
e. Whether the proposed rolling margin workflow requires one or more additional approvers.  
f. Backup frequency and retention period, and the required recovery objectives.  
g. Final API framework selection (Express or NestJS) and detailed deployment configuration.

---

## Appendix A – Key Business Rules Reference

| Rule | Design treatment |
|---|---|
| Base unit precision | Store base-unit stock to three decimal places; round only for display |
| Standard lengths | TMT bars: 12 m; pipes: 6 m unless item-specific length differs |
| Minimum offcut | TMT: 1 m; pipes: 0.5 m; shorter remainder becomes scrap |
| Seconds/scrap valuation | Seconds: 50% of cost; scrap: nil until Accounts decides otherwise |
| Steel transfer variance | Above 0.5% requires Yard Supervisor note before closure |
| Count approval | Up to 0.5%: Showroom Manager/Yard Supervisor; above: Administrator |
| Regrading approval | More than 20 boxes, 100 kg or Rs. 10,000 at cost: Administrator |
| Receipt tolerance | 0.5% of invoice weight; above tolerance flagged for Purchase Manager |
| Adjustment reasons | Breakage, wastage in cutting, miscount, found, sample, theft suspected, other (note required) |
| Deletion | No deletion; items, users and sites are made inactive |

## Appendix B – Important API Contracts

| Method and endpoint | Purpose |
|---|---|
| `POST /api/v1/auth/login` | Sign in |
| `GET /api/v1/products?search=` | Item search |
| `GET /api/v1/stock?productId=` | Stock by site, including in-transit |
| `POST /api/v1/receipts` | Receive against a PO line |
| `POST /api/v1/transfers` | Dispatch a transfer |
| `POST /api/v1/transfers/{id}/receive` | Receive a transfer |
| `POST /api/v1/counts` | Create a count |
| `POST /api/v1/counts/{id}/approve` | Approve a count adjustment |
| `GET /api/v1/health` | Health check |

API request/response schemas, authentication format, pagination, error codes and idempotency behaviour must be documented in the API implementation specification.

## Appendix C – Client Approval

This document is a revised design proposal. Items marked as open decisions must be confirmed by the client before the related automatic calculation or write-off is enabled.

| For Kovai Build Mart | For LogicVeda Technologies |
|---|---|
| Name: Karthik Subramaniam | Name: Team Lead, Project Team |
| Designation: General Manager | Designation: Team Lead |
| Signature: __________________________ | Signature: __________________________ |
| Date: ______________________________ | Date: ______________________________ |

---

## Approval Record

- Sections 12A, 13 and 13A of Release 1.1 are recorded as approved in writing by Karthik Subramaniam (client) on 16 December 2026. Open decisions (a) to (e) and the count approval tiers were recorded as pending.
- Release 1.3: on 25 December 2026 Karthik Subramaniam (General Manager, Kovai Build Mart) approved in writing, in the client chat, the data model and ledger changes, including the rule that a variant is locked once it has stock movements. Count approval tiers and open decisions remain pending.

**End of Document**
