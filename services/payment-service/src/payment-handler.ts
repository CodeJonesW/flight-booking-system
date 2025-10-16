import { 
  SQSClient, 
  ReceiveMessageCommand, 
  DeleteMessageCommand 
} from '@aws-sdk/client-sqs';
import { PaymentDatabase } from './db';

export class PaymentHandler {
  private db: PaymentDatabase;
  private sqsClient: SQSClient;
  private queueUrl: string;
  private isRunning: boolean = false;

  constructor(
    db: PaymentDatabase, 
    sqsClient: SQSClient, 
    queueUrl: string
  ) {
    this.db = db;
    this.sqsClient = sqsClient;
    this.queueUrl = queueUrl;
  }

  async start(): Promise<void> {
    this.isRunning = true;
    console.log('Payment handler started, polling for messages...');

    while (this.isRunning) {
      try {
        await this.pollMessages();
      } catch (error) {
        console.error('Error polling messages:', error);
        // Continue polling even after errors
      }

      // Small delay between polls
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }

  stop(): void {
    this.isRunning = false;
    console.log('Payment handler stopped');
  }

  private async pollMessages(): Promise<void> {
    const command = new ReceiveMessageCommand({
      QueueUrl: this.queueUrl,
      MaxNumberOfMessages: 10,
      WaitTimeSeconds: 5,
      MessageAttributeNames: ['All']
    });

    const response = await this.sqsClient.send(command);

    if (!response.Messages || response.Messages.length === 0) {
      return;
    }

    console.log(`Received ${response.Messages.length} messages from queue`);

    for (const message of response.Messages) {
      try {
        await this.handleMessage(message.Body!);

        // Delete message from queue
        await this.sqsClient.send(new DeleteMessageCommand({
          QueueUrl: this.queueUrl,
          ReceiptHandle: message.ReceiptHandle!
        }));

        console.log('Message processed and deleted from queue');
      } catch (error) {
        console.error('Error handling message:', error);
        // Message will become visible again for retry
      }
    }
  }

  private async handleMessage(messageBody: string): Promise<void> {
    const event = JSON.parse(messageBody);

    if (event.eventType === 'flight.booked') {
      await this.handleFlightBooked(event);
    }
  }

  private async handleFlightBooked(event: any): Promise<void> {
    const { eventId, payload } = event;

    await this.db.processPayment(eventId, {
      flightId: payload.id,
      passenger: payload.passenger,
      amount: payload.price,
      status: 'completed'
    });
  }
}
