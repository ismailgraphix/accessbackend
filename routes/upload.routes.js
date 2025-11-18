// routes/upload.routes.js
import express from 'express';
import { uploadProfileImage, deleteProfileImage } from '../controllers/upload.controller.js';
import  authorize  from '../middlewares/auth.middleware.js';
import { upload } from '../middlewares/upload.middleware.js';

const router = express.Router();

// Upload profile image (protected route)
router.post(
    '/profile-image',
    authorize,
    upload.single('image'), // 'image' is the field name
    uploadProfileImage
);

// Delete profile image (protected route)
router.delete('/profile-image', authorize, deleteProfileImage);

export default router;