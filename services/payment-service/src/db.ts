import { Pool } from 'pg';

export interface Payment {
  id?: number;
  flightId: string;
  passenger: string;
  amount: number;
  status: string;
}

export class PaymentDatabase {
  private pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString });
  }

  async isEventProcessed(eventId: string): Promise<boolean> {
    const result = await this.pool.query(
      'SELECT 1 FROM processed_events WHERE event_id = $1',
      [eventId]
    );
    return result.rows.length > 0;
  }

  async processPayment(
    eventId: string, 
    payment: Payment
  ): Promise<void> {
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');

      // Check idempotency (within transaction)
      const alreadyProcessed = await client.query(
        'SELECT 1 FROM processed_events WHERE event_id = $1 FOR UPDATE',
        [eventId]
      );

      if (alreadyProcessed.rows.length > 0) {
        console.log(`Event ${eventId} already processed, skipping`);
        await client.query('ROLLBACK');
        return;
      }

      // Process payment
      await client.query(
        `INSERT INTO payments (flight_id, passenger, amount, status) 
         VALUES ($1, $2, $3, $4)`,
        [payment.flightId, payment.passenger, payment.amount, payment.status]
      );

      // Mark event as processed
      await client.query(
        'INSERT INTO processed_events (event_id) VALUES ($1)',
        [eventId]
      );

      await client.query('COMMIT');
      console.log(`Payment processed for flight ${payment.flightId}, event ${eventId}`);
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error processing payment, transaction rolled back:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  async getPaymentByFlightId(flightId: string): Promise<Payment | null> {
    const result = await this.pool.query(
      'SELECT * FROM payments WHERE flight_id = $1',
      [flightId]
    );

    if (result.rows.length === 0) return null;

    const row = result.rows[0];
    return {
      id: row.id,
      flightId: row.flight_id,
      passenger: row.passenger,
      amount: row.amount,
      status: row.status
    };
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
