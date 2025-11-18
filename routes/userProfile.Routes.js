import express from 'express';
import {
    getUserProfile,
    updateUserProfile,
    uploadProfileImage,
    deleteProfileImage,
    changePassword,
} from '../controllers/userProfile.controller.js';
import  authorize  from '../middlewares/auth.middleware.js';
import { upload } from '../middlewares/upload.middleware.js';

const router = express.Router();

// All routes require authentication
router.use(authorize);

// Get current user profile
router.get('/me', getUserProfile);

// Update user profile
router.put('/me', updateUserProfile);

// Upload profile image
router.post('/me/image', upload.single('image'), uploadProfileImage);

// Delete profile image
router.delete('/me/image', deleteProfileImage);

// Change password
router.put('/me/password', changePassword);

export default router;