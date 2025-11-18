// routes/publicEvent.routes.js
import express from 'express';
import {
    getPublishedEvents,
    getEventBySlug,
    getCategories,
} from '../controllers/publicEvent.controller.js';

const router = express.Router();

// Public routes (no authentication required)

// Get all published events
router.get('/', getPublishedEvents);

// Get event by slug
router.get('/:slug', getEventBySlug);

// Get all categories
router.get('/categories/all', getCategories);

export default router;