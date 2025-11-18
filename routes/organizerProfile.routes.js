import express from 'express';
import {
    getOrganizerProfile,
    updateOrganizerProfile,
    uploadVerificationDocuments,
    getProfileCompletionStatus,
} from '../controllers/organizerProfile.controller.js';
import  authorize  from '../middlewares/auth.middleware.js';
import { isOrganizer } from '../middlewares/roleCheck.middleware.js';
import { upload } from '../middlewares/upload.middleware.js';

const router = express.Router();

// All routes require authentication and organizer role
router.use(authorize);
router.use(isOrganizer);

// Get organizer profile
router.get('/', getOrganizerProfile);

// Update organizer profile
router.put('/', updateOrganizerProfile);

// Get profile completion status
router.get('/completion-status', getProfileCompletionStatus);

// Upload verification documents (multiple files)
router.post(
    '/verification-documents',
    upload.array('documents', 5), // Max 5 files
    uploadVerificationDocuments
);

export default router;