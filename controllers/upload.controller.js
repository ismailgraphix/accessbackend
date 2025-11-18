// controllers/upload.controller.js
import cloudinary from '../config/cloudinary.js';
import prisma from '../prisma/client.js';

// Helper function to upload to Cloudinary
const uploadToCloudinary = (fileBuffer, folder = 'profile-images') => {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            {
                folder,
                resource_type: 'image',
                transformation: [
                    { width: 500, height: 500, crop: 'fill' }, // Resize to 500x500
                    { quality: 'auto' }, // Auto optimize quality
                ],
            },
            (error, result) => {
                if (error) reject(error);
                else resolve(result);
            }
        );

        uploadStream.end(fileBuffer);
    });
};

// Upload profile image
export const uploadProfileImage = async (req, res, next) => {
    try {
        const userId = req.user.userId; // From auth middleware

        if (!req.file) {
            const error = new Error('No image file provided');
            error.statusCode = 400;
            throw error;
        }

        // Upload to Cloudinary
        const result = await uploadToCloudinary(req.file.buffer, 'profile-images');

        // Update user profile
        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: { profileImageUrl: result.secure_url },
            select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                phoneNumber: true,
                profileImageUrl: true,
                role: true,
            },
        });

        res.status(200).json({
            success: true,
            message: 'Profile image uploaded successfully',
            data: {
                user: updatedUser,
                imageUrl: result.secure_url,
            },
        });
    } catch (error) {
        next(error);
    }
};

// Delete old profile image (optional - good for cleanup)
export const deleteProfileImage = async (req, res, next) => {
    try {
        const userId = req.user.userId;

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { profileImageUrl: true },
        });

        if (user?.profileImageUrl) {
            // Extract public_id from Cloudinary URL
            const urlParts = user.profileImageUrl.split('/');
            const publicId = urlParts[urlParts.length - 1].split('.')[0];
            const folder = urlParts[urlParts.length - 2];

            // Delete from Cloudinary
            await cloudinary.uploader.destroy(`${folder}/${publicId}`);
        }

        // Update user profile
        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: { profileImageUrl: null },
            select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                phoneNumber: true,
                profileImageUrl: true,
                role: true,
            },
        });

        res.status(200).json({
            success: true,
            message: 'Profile image deleted successfully',
            data: { user: updatedUser },
        });
    } catch (error) {
        next(error);
    }
};