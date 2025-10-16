# Flight Booking System - Transactional Outbox Pattern

A complete implementation of the transactional outbox pattern demonstrating reliable event publishing and idempotent event processing in a distributed microservices architecture.

## Architecture

This system consists of:
- **Flight Service**: Handles flight bookings and writes events to an outbox table
- **Payment Service**: Consumes events from SQS and processes payments idempotently
- **PostgreSQL**: Shared database with transactional outbox
- **LocalStack**: Local AWS SQS mock for event messaging

## Prerequisites

- Docker and Docker Compose
- Node.js 18+ (for local development)
- npm

## Quick Start

1. Clone the repository:
```bash
git clone <your-repo-url>
cd flight-booking-system
```

2. Start the infrastructure and services:
```bash
docker-compose up -d
```

3. Wait for services to be healthy (~10 seconds):
```bash
docker-compose ps
```

4. Install test dependencies:
```bash
npm install
```

5. Run the E2E tests:
```bash
npm run test:e2e
```

## Running Tests

### Full test suite:
```bash
npm test
```

This will:
1. Start PostgreSQL and LocalStack
2. Start both services
3. Run all E2E tests
4. Clean up

### Individual test commands:
```bash
# Start infrastructure only
npm run test:setup

# Start services
npm run test:services

# Run tests (assumes infrastructure and services are running)
npm run test:e2e

# Clean up everything
npm run test:teardown
```

## Project Structure
```
flight-booking-system/
├── services/
│   ├── flight-service/          # Flight booking service with outbox
│   │   ├── src/
│   │   │   ├── db.ts           # Database operations
│   │   │   ├── flight-controller.ts
│   │   │   ├── outbox-processor.ts  # Polls outbox and publishes
│   │   │   └── index.ts
│   │   ├── Dockerfile
│   │   └── package.json
│   └── payment-service/         # Payment processing service
│       ├── src/
│       │   ├── db.ts           # Database with idempotency
│       │   ├── payment-handler.ts
│       │   └── index.ts
│       ├── Dockerfile
│       └── package.json
├── tests/
│   ├── e2e/
│   │   ├── flight-booking.test.ts    # Happy path tests
│   │   └── idempotency.test.ts       # Duplicate event tests
│   └── helpers/
│       ├── test-database.ts
│       └── wait-for.ts
├── docker-compose.yml
├── init-db.sql                  # Database schema
└── localstack-init/
    └── create-queue.sh          # SQS queue setup
```

## How It Works

### Transactional Outbox Pattern

1. **Flight Service** receives a booking request
2. In a single database transaction:
   - Inserts flight record
   - Inserts event into outbox table
3. **Outbox Processor** (background job):
   - Polls outbox table for unprocessed events
   - Publishes events to SQS
   - Marks events as processed
4. **Payment Service**:
   - Receives events from SQS
   - Checks idempotency (has this event been processed?)
   - Processes payment and marks event as processed (single transaction)

### Key Features

- ✅ Guaranteed event delivery (transactional outbox)
- ✅ Idempotent event processing (no duplicate payments)
- ✅ Automatic retry on failures
- ✅ Transaction rollback safety
- ✅ Works with any message queue

## API Usage

### Book a Flight
```bash
curl -X POST http://localhost:3000/api/flights \
  -H "Content-Type: application/json" \
  -d '{
    "id": "FL123",
    "passenger": "John Doe",
    "destination": "New York",
    "price": 500
  }'
```

### Check Health
```bash
curl http://localhost:3000/health
```

## Database Schema

The system uses four main tables:

- `flights` - Flight bookings
- `outbox` - Events to be published (transactional outbox)
- `payments` - Processed payments
- `processed_events` - Idempotency tracking

See `init-db.sql` for full schema.

## Development

### Running Services Locally (without Docker)

1. Start infrastructure:
```bash
docker-compose up -d postgres localstack
```

2. Install dependencies for each service:
```bash
cd services/flight-service && npm install
cd services/payment-service && npm install
```

3. Run services:
```bash
# Terminal 1
cd services/flight-service
npm run dev

# Terminal 2
cd services/payment-service
npm run dev
```

### Building Docker Images
```bash
docker-compose build
```

## Testing Scenarios

The test suite covers:

1. **Happy Path**: Flight booking → Event published → Payment processed
2. **Concurrency**: Multiple simultaneous bookings
3. **Idempotency**: Duplicate events don't create duplicate payments
4. **Transaction Rollback**: Failed bookings don't create events
5. **Eventual Consistency**: System handles delays in event processing

## Troubleshooting

### Services won't start
```bash
# Check logs
docker-compose logs flight-service
docker-compose logs payment-service

# Restart everything
docker-compose down -v
docker-compose up -d
```

### Tests failing
```bash
# Make sure services are healthy
docker-compose ps

# Check database
docker-compose exec postgres psql -U postgres -d flightdb -c "SELECT * FROM outbox;"

# Check LocalStack
curl http://localhost:4566/_localstack/health
```

### Can't connect to database
Make sure port 5432 isn't already in use:
```bash
lsof -i :5432
```

## Resources

- [Transactional Outbox Pattern](https://microservices.io/patterns/data/transactional-outbox.html)
- [AWS Prescriptive Guidance - Transactional Outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)
- [LocalStack Documentation](https://docs.localstack.cloud/)

## Blog Posts

This implementation is discussed in detail in these blog posts:
- [Transactional Outbox Pattern and Idempotency](./blog/transactional-outbox-pattern.md)
- [Testing Distributed Systems: Beyond Unit Tests](./blog/testing-distributed-systems.md)

## License

MIT
```

**`.gitignore`**
```
# Dependencies
node_modules/
package-lock.json

# Build output
dist/
build/

# Environment variables
.env
.env.local

# IDE
.vscode/
.idea/
*.swp
*.swo

# OS
.DS_Store
Thumbs.db

# Logs
*.log
npm-debug.log*

# Test coverage
coverage/

# Docker
.docker/

# LocalStack
.localstack/
```

**`.dockerignore`** (create in both service directories)
```
node_modules
npm-debug.log
dist
.git
.gitignore
README.md
