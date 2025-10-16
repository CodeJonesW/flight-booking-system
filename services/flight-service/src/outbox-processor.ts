import { SQSClient, SendMessageCommand } from '@aws-sdk/client-sqs';
import { Database } from './db';

export class OutboxProcessor {
  private db: Database;
  private sqsClient: SQSClient;
  private queueUrl: string;
  private intervalId?: NodeJS.Timeout;
  private isProcessing: boolean = false;

  constructor(db: Database, sqsClient: SQSClient, queueUrl: string) {
    this.db = db;
    this.sqsClient = sqsClient;
    this.queueUrl = queueUrl;
  }

  start(intervalMs: number = 1000): void {
    console.log(`Starting outbox processor with ${intervalMs}ms interval`);
    
    this.intervalId = setInterval(async () => {
      if (!this.isProcessing) {
        await this.processOutbox();
      }
    }, intervalMs);
  }

  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = undefined;
      console.log('Outbox processor stopped');
    }
  }

  async processOutbox(): Promise<void> {
    this.isProcessing = true;

    try {
      const events = await this.db.getUnprocessedEvents(10);

      if (events.length === 0) {
        this.isProcessing = false;
        return;
      }

      console.log(`Processing ${events.length} events from outbox`);

      for (const event of events) {
        try {
          // Publish to SQS
          const command = new SendMessageCommand({
            QueueUrl: this.queueUrl,
            MessageBody: JSON.stringify({
              eventId: event.eventId,
              eventType: event.eventType,
              payload: event.payload
            }),
            MessageGroupId: event.aggregateId,
            MessageDeduplicationId: event.eventId
          });

          await this.sqsClient.send(command);
          
          console.log(`Published event ${event.eventId} to SQS`);

          // Mark as processed
          await this.db.markEventProcessed(event.eventId);
        } catch (error) {
          console.error(`Failed to process event ${event.eventId}:`, error);
          // Event remains unprocessed, will retry on next poll
        }
      }
    } catch (error) {
      console.error('Error in processOutbox:', error);
    } finally {
      this.isProcessing = false;
    }
  }
}
