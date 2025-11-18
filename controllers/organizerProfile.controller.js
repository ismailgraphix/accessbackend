import prisma from '../prisma/client.js';
import cloudinary from '../config/cloudinary.js';

// Helper function to upload to Cloudinary
const uploadToCloudinary = (fileBuffer, folder = 'documents') => {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            {
                folder,
                resource_type: 'auto', // Accepts images, PDFs, etc.
            },
            (error, result) => {
                if (error) reject(error);
                else resolve(result);
            }
        );
        uploadStream.end(fileBuffer);
    });
};

// Get organizer profile
export const getOrganizerProfile = async (req, res, next) => {
    try {
        const userId = req.user.id;

        // Check if user is an organizer
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { role: true }
        });

        if (user.role !== 'ORGANIZER') {
            const error = new Error('Only organizers can access this resource');
            error.statusCode = 403;
            throw error;
        }

        const profile = await prisma.organizerProfile.findUnique({
            where: { userId },
            include: {
                user: {
                    select: {
                        id: true,
                        email: true,
                        firstName: true,
                        lastName: true,
                        phoneNumber: true,
                        role: true,
                    }
                }
            }
        });

        if (!profile) {
            const error = new Error('Organizer profile not found');
            error.statusCode = 404;
            throw error;
        }

        res.status(200).json({
            success: true,
            data: { profile },
        });
    } catch (error) {
        next(error);
    }
};

// Complete/Update organizer profile
export const updateOrganizerProfile = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const {
            businessName,
            businessDescription,
            businessEmail,
            businessPhone,
            businessWebsite,
            addressLine1,
            addressLine2,
            city,
            state,
            country,
            postalCode,
            bankName,
            accountNumber,
            accountName,
            bankCode,
        } = req.body;

        // Check if user is an organizer
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { role: true }
        });

        if (user.role !== 'ORGANIZER') {
            const error = new Error('Only organizers can update this profile');
            error.statusCode = 403;
            throw error;
        }

        // Validate business email if provided
        if (businessEmail) {
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(businessEmail)) {
                const error = new Error('Invalid business email format');
                error.statusCode = 400;
                throw error;
            }
        }

        // Validate account number if provided
        if (accountNumber && !/^\d{10}$/.test(accountNumber)) {
            const error = new Error('Account number must be 10 digits');
            error.statusCode = 400;
            throw error;
        }

        // Update profile
        const updatedProfile = await prisma.organizerProfile.upsert({
            where: { userId },
            update: {
                ...(businessName && { businessName: businessName.trim() }),
                ...(businessDescription && { businessDescription: businessDescription.trim() }),
                ...(businessEmail && { businessEmail: businessEmail.toLowerCase().trim() }),
                ...(businessPhone && { businessPhone: businessPhone.trim() }),
                ...(businessWebsite && { businessWebsite: businessWebsite.trim() }),
                ...(addressLine1 !== undefined && { addressLine1: addressLine1?.trim() || null }),
                ...(addressLine2 !== undefined && { addressLine2: addressLine2?.trim() || null }),
                ...(city !== undefined && { city: city?.trim() || null }),
                ...(state !== undefined && { state: state?.trim() || null }),
                ...(country !== undefined && { country: country?.trim() || null }),
                ...(postalCode !== undefined && { postalCode: postalCode?.trim() || null }),
                ...(bankName !== undefined && { bankName: bankName?.trim() || null }),
                ...(accountNumber !== undefined && { accountNumber: accountNumber?.trim() || null }),
                ...(accountName !== undefined && { accountName: accountName?.trim() || null }),
                ...(bankCode !== undefined && { bankCode: bankCode?.trim() || null }),
            },
            create: {
                userId,
                businessName: businessName?.trim() || null,
                businessDescription: businessDescription?.trim() || null,
                businessEmail: businessEmail?.toLowerCase().trim() || null,
                businessPhone: businessPhone?.trim() || null,
                businessWebsite: businessWebsite?.trim() || null,
                addressLine1: addressLine1?.trim() || null,
                addressLine2: addressLine2?.trim() || null,
                city: city?.trim() || null,
                state: state?.trim() || null,
                country: country?.trim() || null,
                postalCode: postalCode?.trim() || null,
                bankName: bankName?.trim() || null,
                accountNumber: accountNumber?.trim() || null,
                accountName: accountName?.trim() || null,
                bankCode: bankCode?.trim() || null,
            },
            include: {
                user: {
                    select: {
                        id: true,
                        email: true,
                        firstName: true,
                        lastName: true,
                        phoneNumber: true,
                        role: true,
                    }
                }
            }
        });

        res.status(200).json({
            success: true,
            message: 'Organizer profile updated successfully',
            data: { profile: updatedProfile },
        });
    } catch (error) {
        next(error);
    }
};

// Upload verification documents
export const uploadVerificationDocuments = async (req, res, next) => {
    try {
        const userId = req.user.id;

        if (!req.files || req.files.length === 0) {
            const error = new Error('No files provided');
            error.statusCode = 400;
            throw error;
        }

        // Check if user is an organizer
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { role: true }
        });

        if (user.role !== 'ORGANIZER') {
            const error = new Error('Only organizers can upload verification documents');
            error.statusCode = 403;
            throw error;
        }

        // Upload all files to Cloudinary
        const uploadPromises = req.files.map(file =>
            uploadToCloudinary(file.buffer, 'verification-documents')
        );

        const uploadResults = await Promise.all(uploadPromises);

        // Prepare documents data
        const documents = uploadResults.map((result, index) => ({
            url: result.secure_url,
            publicId: result.public_id,
            originalName: req.files[index].originalname,
            uploadedAt: new Date().toISOString(),
        }));

        // Update organizer profile with documents
        const updatedProfile = await prisma.organizerProfile.update({
            where: { userId },
            data: {
                verificationDocuments: documents,
            },
            include: {
                user: {
                    select: {
                        id: true,
                        email: true,
                        firstName: true,
                        lastName: true,
                        role: true,
                    }
                }
            }
        });

        res.status(200).json({
            success: true,
            message: 'Verification documents uploaded successfully',
            data: {
                profile: updatedProfile,
                documents
            },
        });
    } catch (error) {
        next(error);
    }
};

// Check profile completion status
export const getProfileCompletionStatus = async (req, res, next) => {
    try {
        const userId = req.user.id;

        const profile = await prisma.organizerProfile.findUnique({
            where: { userId },
        });

        if (!profile) {
            return res.status(200).json({
                success: true,
                data: {
                    completed: false,
                    completionPercentage: 0,
                    missingFields: [
                        'businessName',
                        'businessDescription',
                        'businessEmail',
                        'businessPhone',
                        'addressLine1',
                        'city',
                        'state',
                        'country',
                        'bankName',
                        'accountNumber',
                        'accountName',
                    ]
                },
            });
        }

        // Calculate completion
        const requiredFields = [
            'businessName',
            'businessDescription',
            'businessEmail',
            'businessPhone',
            'addressLine1',
            'city',
            'state',
            'country',
            'bankName',
            'accountNumber',
            'accountName',
        ];

        const missingFields = requiredFields.filter(field => !profile[field]);
        const completionPercentage = Math.round(
            ((requiredFields.length - missingFields.length) / requiredFields.length) * 100
        );

        res.status(200).json({
            success: true,
            data: {
                completed: missingFields.length === 0,
                completionPercentage,
                missingFields,
                isVerified: profile.isVerified,
            },
        });
    } catch (error) {
        next(error);
    }
};