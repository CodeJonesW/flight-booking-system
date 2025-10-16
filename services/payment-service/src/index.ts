import { SQSClient } from '@aws-sdk/client-sqs';
import { PaymentDatabase } from './db';
import { PaymentHandler } from './payment-handler';

const DATABASE_URL = process.env.DATABASE_URL || 
  'postgresql://postgres:password@localhost:5432/flightdb';
const SQS_ENDPOINT = process.env.SQS_ENDPOINT || 'http://localhost:4566';
const QUEUE_URL = process.env.QUEUE_URL || 
  'http://localhost:4566/000000000000/flight-events.fifo';

console.log('Starting payment service...');
console.log('Database URL:', DATABASE_URL);
console.log('SQS Endpoint:', SQS_ENDPOINT);
console.log('Queue URL:', QUEUE_URL);

const db = new PaymentDatabase(DATABASE_URL);

const sqsClient = new SQSClient({
  region: 'us-east-1',
  endpoint: SQS_ENDPOINT,
  credentials: {
    accessKeyId: 'test',
    secretAccessKey: 'test'
  }
});

const handler = new PaymentHandler(db, sqsClient, QUEUE_URL);

handler.start().catch(error => {
  console.error('Payment handler failed:', error);
  process.exit(1);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully');
  handler.stop();
  await db.close();
  process.exit(0);
});
