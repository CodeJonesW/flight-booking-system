import { Pool } from 'pg';
import { v4 as uuidv4 } from 'uuid';

export interface Flight {
  id: string;
  passenger: string;
  destination: string;
  price: number;
}

export interface OutboxEvent {
  id?: number;
  eventId: string;
  aggregateId: string;
  eventType: string;
  payload: any;
  createdAt?: Date;
  processedAt?: Date;
}

export class Database {
  private pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString });
  }

  async bookFlight(flight: Flight): Promise<void> {
    const client = await this.pool.connect();
    
    try {
      await client.query('BEGIN');

      // Insert flight
      await client.query(
        'INSERT INTO flights (id, passenger, destination, price) VALUES ($1, $2, $3, $4)',
        [flight.id, flight.passenger, flight.destination, flight.price]
      );

      // Insert outbox event
      const eventId = uuidv4();
      await client.query(
        `INSERT INTO outbox (event_id, aggregate_id, event_type, payload) 
         VALUES ($1, $2, $3, $4)`,
        [
          eventId,
          flight.id,
          'flight.booked',
          JSON.stringify(flight)
        ]
      );

      await client.query('COMMIT');
      console.log(`Flight ${flight.id} booked and event ${eventId} added to outbox`);
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Error booking flight, transaction rolled back:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  async getUnprocessedEvents(limit: number = 10): Promise<OutboxEvent[]> {
    const result = await this.pool.query(
      `SELECT id, event_id, aggregate_id, event_type, payload, created_at
       FROM outbox 
       WHERE processed_at IS NULL 
       ORDER BY created_at ASC 
       LIMIT $1`,
      [limit]
    );

    return result.rows.map(row => ({
      id: row.id,
      eventId: row.event_id,
      aggregateId: row.aggregate_id,
      eventType: row.event_type,
      payload: row.payload,
      createdAt: row.created_at
    }));
  }

  async markEventProcessed(eventId: string): Promise<void> {
    await this.pool.query(
      'UPDATE outbox SET processed_at = CURRENT_TIMESTAMP WHERE event_id = $1',
      [eventId]
    );
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
