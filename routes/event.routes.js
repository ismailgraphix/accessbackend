import express from 'express';
import {
    createEvent,
    getMyEvents,
    getEventById,
    updateEvent,
    deleteEvent,
    getEventOrders,
} from '../controllers/event.controller.js';
import authorize from '../middleware/auth.middleware.js';
import { isOrganizer, isOrganizerOrAdmin } from '../middleware/roleCheck.middleware.js';
import { upload } from '../middleware/upload.middleware.js';

const router = express.Router();

// All routes require authentication
router.use(authorize);

// Create event (organizers only)
router.post('/', isOrganizer, upload.single('banner'), createEvent);

// Get organizer's events
router.get('/my-events', isOrganizerOrAdmin, getMyEvents);

// Get single event
router.get('/:id', getEventById);

// Update event (owner or admin)
router.put('/:id', upload.single('banner'), updateEvent);

// Delete event (owner or admin)
router.delete('/:id', deleteEvent);

// Get event orders (owner or admin)
router.get('/:id/orders', getEventOrders);

export default router;