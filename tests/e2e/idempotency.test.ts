import axios from 'axios';
import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs';
import { TestDatabase } from '../helpers/test-database';
import { waitFor } from '../helpers/wait-for';

describe('Idempotency Tests', () => {
  let testDb: TestDatabase;
  let sqsClient: SQSClient;
  const FLIGHT_SERVICE_URL = 'http://localhost:3000/api';
  const QUEUE_URL = 'http://localhost:4566/000000000000/flight-events.fifo';

  beforeAll(() => {
    testDb = new TestDatabase(
      'postgresql://postgres:password@localhost:5432/flightdb'
    );

    sqsClient = new SQSClient({
      region: 'us-east-1',
      endpoint: 'http://localhost:4566',
      credentials: {
        accessKeyId: 'test',
        secretAccessKey: 'test'
      }
    });
  });

  beforeEach(async () => {
    await testDb.cleanAll();
  });

  afterAll(async () => {
    await testDb.close();
  });

  it('should handle duplicate events idempotently', async () => {
    // Book a flight
    await axios.post(`${FLIGHT_SERVICE_URL}/flights`, {
      id: 'FL123',
      passenger: 'John Doe',
      destination: 'New York',
      price: 500
    });

    // Wait for first payment to be processed
    await waitFor(async () => {
      const payments = await testDb.getPayments();
      return payments.length > 0;
    }, { timeout: 10000 });

    const paymentsAfterFirst = await testDb.getPayments();
    expect(paymentsAfterFirst).toHaveLength(1);

    // Get the event ID that was processed
    const processedEvents = await testDb.getProcessedEvents();
    const eventId = processedEvents[0].event_id;

    // Manually send duplicate event to SQS
    await sqsClient.send(new SendMessageCommand({
      QueueUrl: QUEUE_URL,
      MessageBody: JSON.stringify({
        eventId: eventId,
        eventType: 'flight.booked',
        payload: {
          id: 'FL123',
          passenger: 'John Doe',
          destination: 'New York',
          price: 500
        }
      }),
      MessageGroupId: 'FL123',
      MessageDeduplicationId: `${eventId}-duplicate`
    }));

    // Wait a bit for potential duplicate processing
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Should still only have one payment
    const paymentsAfterDuplicate = await testDb.getPayments();
    expect(paymentsAfterDuplicate).toHaveLength(1);
    expect(paymentsAfterDuplicate[0].flight_id).toBe('FL123');
    expect(paymentsAfterDuplicate[0].amount).toBe(500);
  });
});
