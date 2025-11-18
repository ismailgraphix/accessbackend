import prisma from '../prisma/client.js';
import cloudinary from '../config/cloudinary.js';
import bcrypt from 'bcryptjs';

// Helper function to upload to Cloudinary
const uploadToCloudinary = (fileBuffer, folder = 'profile-images') => {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            {
                folder,
                resource_type: 'image',
                transformation: [
                    { width: 500, height: 500, crop: 'fill' },
                    { quality: 'auto' },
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

// Get user profile
export const getUserProfile = async (req, res, next) => {
    try {
        const userId = req.user.id;

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                phoneNumber: true,
                profileImageUrl: true,
                role: true,
                status: true,
                emailVerified: true,
                createdAt: true,
                lastLoginAt: true,
            },
        });

        if (!user) {
            const error = new Error('User not found');
            error.statusCode = 404;
            throw error;
        }

        res.status(200).json({
            success: true,
            data: { user },
        });
    } catch (error) {
        next(error);
    }
};

// Update user profile
export const updateUserProfile = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const { firstName, lastName, phoneNumber } = req.body;

        // Validate phone number if provided
        if (phoneNumber) {
            const cleanPhone = phoneNumber.replace(/\s/g, '');
            const phoneRegex = /^(\+234|0)[789][01]\d{8}$/;

            if (!phoneRegex.test(cleanPhone)) {
                const error = new Error('Invalid phone number. Use format: +2348012345678 or 08012345678');
                error.statusCode = 400;
                throw error;
            }
        }

        // Update user
        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: {
                ...(firstName && { firstName: firstName.trim() }),
                ...(lastName && { lastName: lastName.trim() }),
                ...(phoneNumber !== undefined && { phoneNumber: phoneNumber?.trim() || null }),
            },
            select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                phoneNumber: true,
                profileImageUrl: true,
                role: true,
                status: true,
            },
        });

        res.status(200).json({
            success: true,
            message: 'Profile updated successfully',
            data: { user: updatedUser },
        });
    } catch (error) {
        next(error);
    }
};

// Upload profile image
export const uploadProfileImage = async (req, res, next) => {
    try {
        const userId = req.user.id;

        if (!req.file) {
            const error = new Error('No image file provided');
            error.statusCode = 400;
            throw error;
        }

        // Get current user to delete old image
        const currentUser = await prisma.user.findUnique({
            where: { id: userId },
            select: { profileImageUrl: true },
        });

        // Delete old image from Cloudinary if exists
        if (currentUser?.profileImageUrl) {
            try {
                const urlParts = currentUser.profileImageUrl.split('/');
                const publicIdWithExt = urlParts[urlParts.length - 1];
                const publicId = publicIdWithExt.split('.')[0];
                const folder = urlParts[urlParts.length - 2];
                await cloudinary.uploader.destroy(`${folder}/${publicId}`);
            } catch (err) {
                console.error('Failed to delete old image:', err);
            }
        }

        // Upload new image to Cloudinary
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

// Delete profile image
export const deleteProfileImage = async (req, res, next) => {
    try {
        const userId = req.user.id;

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { profileImageUrl: true },
        });

        if (user?.profileImageUrl) {
            try {
                const urlParts = user.profileImageUrl.split('/');
                const publicIdWithExt = urlParts[urlParts.length - 1];
                const publicId = publicIdWithExt.split('.')[0];
                const folder = urlParts[urlParts.length - 2];
                await cloudinary.uploader.destroy(`${folder}/${publicId}`);
            } catch (err) {
                console.error('Failed to delete image from Cloudinary:', err);
            }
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

// Change password
export const changePassword = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const { currentPassword, newPassword } = req.body;

        // Validate inputs
        if (!currentPassword || !newPassword) {
            const error = new Error('Current password and new password are required');
            error.statusCode = 400;
            throw error;
        }

        if (newPassword.length < 8) {
            const error = new Error('New password must be at least 8 characters');
            error.statusCode = 400;
            throw error;
        }

        // Get user with password
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, passwordHash: true },
        });

        if (!user || !user.passwordHash) {
            const error = new Error('User not found or password not set');
            error.statusCode = 404;
            throw error;
        }

        // Verify current password
        const isPasswordValid = await bcrypt.compare(currentPassword, user.passwordHash);

        if (!isPasswordValid) {
            const error = new Error('Current password is incorrect');
            error.statusCode = 401;
            throw error;
        }

        // Hash new password
        const newPasswordHash = await bcrypt.hash(newPassword, 12);

        // Update password
        await prisma.user.update({
            where: { id: userId },
            data: { passwordHash: newPasswordHash },
        });

        res.status(200).json({
            success: true,
            message: 'Password changed successfully',
        });
    } catch (error) {
        next(error);
    }
};