import express from 'express';
import { SQSClient } from '@aws-sdk/client-sqs';
import { Database } from './db';
import { createFlightController } from './flight-controller';
import { OutboxProcessor } from './outbox-processor';

const app = express();
app.use(express.json());

const DATABASE_URL = process.env.DATABASE_URL || 
  'postgresql://postgres:password@localhost:5432/flightdb';
const SQS_ENDPOINT = process.env.SQS_ENDPOINT || 'http://localhost:4566';
const QUEUE_URL = process.env.QUEUE_URL || 
  'http://localhost:4566/000000000000/flight-events.fifo';

const db = new Database(DATABASE_URL);

const sqsClient = new SQSClient({
  region: 'us-east-1',
  endpoint: SQS_ENDPOINT,
  credentials: {
    accessKeyId: 'test',
    secretAccessKey: 'test'
  }
});

// Set up routes
app.use('/api', createFlightController(db));

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', service: 'flight-service' });
});

// Start outbox processor
const processor = new OutboxProcessor(db, sqsClient, QUEUE_URL);
processor.start(1000);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Flight service listening on port ${PORT}`);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully');
  processor.stop();
  await db.close();
  process.exit(0);
});
