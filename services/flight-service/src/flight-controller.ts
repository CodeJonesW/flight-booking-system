import express, { Request, Response } from 'express';
import { Database, Flight } from './db';

export function createFlightController(db: Database) {
  const router = express.Router();

  router.post('/flights', async (req: Request, res: Response) => {
    try {
      const flight: Flight = {
        id: req.body.id,
        passenger: req.body.passenger,
        destination: req.body.destination,
        price: req.body.price
      };

      await db.bookFlight(flight);

      res.status(201).json({ 
        message: 'Flight booked successfully',
        flight 
      });
    } catch (error: any) {
      console.error('Error booking flight:', error);
      res.status(500).json({ 
        error: 'Failed to book flight',
        message: error.message 
      });
    }
  });

  return router;
}
