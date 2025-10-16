import { Pool } from 'pg';

export class TestDatabase {
  private pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString });
  }

  async cleanAll(): Promise<void> {
    await this.pool.query('TRUNCATE flights, outbox, payments, processed_events CASCADE');
  }

  async getOutboxEvents(): Promise<any[]> {
    const result = await this.pool.query('SELECT * FROM outbox ORDER BY created_at');
    return result.rows;
  }

  async getPayments(): Promise<any[]> {
    const result = await this.pool.query('SELECT * FROM payments');
    return result.rows;
  }

  async getProcessedEvents(): Promise<any[]> {
    const result = await this.pool.query('SELECT * FROM processed_events');
    return result.rows;
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
