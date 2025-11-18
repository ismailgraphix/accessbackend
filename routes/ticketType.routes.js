// routes/ticketType.routes.js
import express from 'express';
import {
    addTicketType,
    updateTicketType,
    deleteTicketType,
} from '../controllers/ticketType.controller.js';
import authorize from '../middleware/auth.middleware.js';

const router = express.Router({ mergeParams: true }); // Important for nested routes

// All routes require authentication
router.use(authorize);

// Add ticket type to event
router.post('/', addTicketType);

// Update ticket type
router.put('/:ticketTypeId', updateTicketType);

// Delete ticket type
router.delete('/:ticketTypeId', deleteTicketType);

export default router;