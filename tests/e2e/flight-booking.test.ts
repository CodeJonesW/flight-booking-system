import axios from 'axios';
import { TestDatabase } from '../helpers/test-database';
import { waitFor } from '../helpers/wait-for';

describe('Flight Booking E2E', () => {
  let testDb: TestDatabase;
  const FLIGHT_SERVICE_URL = 'http://localhost:3000/api';

  beforeAll(() => {
    testDb = new TestDatabase(
      'postgresql://postgres:password@localhost:5432/flightdb'
    );
  });

  beforeEach(async () => {
    await testDb.cleanAll();
  });

  afterAll(async () => {
    await testDb.close();
  });

  it('should book flight and process payment end-to-end', async () => {
    // Book a flight
    const response = await axios.post(`${FLIGHT_SERVICE_URL}/flights`, {
      id: 'FL123',
      passenger: 'John Doe',
      destination: 'New York',
      price: 500
    });

    expect(response.status).toBe(201);

    // Wait for event to appear in outbox
    await waitFor(async () => {
      const events = await testDb.getOutboxEvents();
      return events.length > 0;
    }, { timeout: 5000 });

    // Verify event in outbox
    const outboxEvents = await testDb.getOutboxEvents();
    expect(outboxEvents).toHaveLength(1);
    expect(outboxEvents[0].event_type).toBe('flight.booked');

    // Wait for payment to be processed
    await waitFor(async () => {
      const payments = await testDb.getPayments();
      return payments.length > 0;
    }, { timeout: 10000, timeoutMessage: 'Payment was not processed' });

    // Verify payment was created
    const payments = await testDb.getPayments();
    expect(payments).toHaveLength(1);
    expect(payments[0].flight_id).toBe('FL123');
    expect(payments[0].amount).toBe(500);
    expect(payments[0].status).toBe('completed');

    // Verify event was marked as processed
    const processedEvents = await testDb.getProcessedEvents();
    expect(processedEvents).toHaveLength(1);

    // Verify outbox event was marked as processed
    const finalOutbox = await testDb.getOutboxEvents();
    expect(finalOutbox[0].processed_at).not.toBeNull();
  });

  it('should handle multiple concurrent bookings', async () => {
    const bookings = Array.from({ length: 5 }, (_, i) => 
      axios.post(`${FLIGHT_SERVICE_URL}/flights`, {
        id: `FL${i}`,
        passenger: 'John Doe',
        destination: 'New York',
        price: 500 + i * 100
      })
    );

    await Promise.all(bookings);

    // Wait for all payments to be processed
    await waitFor(async () => {
      const payments = await testDb.getPayments();
      return payments.length === 5;
    }, { timeout: 15000 });

    const payments = await testDb.getPayments();
    expect(payments).toHaveLength(5);

    // Verify all different
    const flightIds = payments.map(p => p.flight_id).sort();
    expect(flightIds).toEqual(['FL0', 'FL1', 'FL2', 'FL3', 'FL4']);
  });

  it('should handle database transaction rollback correctly', async () => {
    // Book a flight
    await axios.post(`${FLIGHT_SERVICE_URL}/flights`, {
      id: 'FL123',
      passenger: 'John Doe',
      destination: 'New York',
      price: 500
    });

    // Try to book with same ID (should fail)
    try {
      await axios.post(`${FLIGHT_SERVICE_URL}/flights`, {
        id: 'FL123', // Duplicate!
        passenger: 'Jane Doe',
        destination: 'Boston',
        price: 300
      });
      fail('Should have thrown error');
    } catch (error: any) {
      expect(error.response.status).toBe(500);
    }

    // Wait a bit
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Should only have one event in outbox (second should have rolled back)
    const outboxEvents = await testDb.getOutboxEvents();
    expect(outboxEvents).toHaveLength(1);
    expect(outboxEvents[0].aggregate_id).toBe('FL123');

    // Should only process one payment
    await waitFor(async () => {
      const payments = await testDb.getPayments();
      return payments.length > 0;
    });

    const payments = await testDb.getPayments();
    expect(payments).toHaveLength(1);
    expect(payments[0].passenger).toBe('John Doe');
  });
});
