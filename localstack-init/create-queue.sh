#!/bin/bash
awslocal sqs create-queue --queue-name flight-events.fifo \
  --attributes FifoQueue=true,ContentBasedDeduplication=false

echo "SQS queue created successfully"
