import prisma from '../prisma/client.js';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { JWT_EXPIRES_IN, JWT_SECRET } from '../config/env.js';

export const signUp = async (req, res, next) => {
    try {
        const {
            firstName,
            lastName,
            email,
            password,
            phoneNumber,  // Optional
            role
        } = req.body;

        // 1. Validate required fields
        if (!firstName || !lastName || !email || !password) {
            const error = new Error('First name, last name, email and password are required');
            error.statusCode = 400;
            throw error;
        }

        if (password.length < 8) {
            const error = new Error('Password must be at least 8 characters');
            error.statusCode = 400;
            throw error;
        }

        // 2. Validate phone number (if provided)
        if (phoneNumber) {
            const cleanPhone = phoneNumber.replace(/\s/g, '');
            // Nigerian format: +234XXXXXXXXXX or 0XXXXXXXXXX
            const phoneRegex = /^(\+234|0)[789][01]\d{8}$/;

            if (!phoneRegex.test(cleanPhone)) {
                const error = new Error('Invalid phone number. Use format: +2348012345678 or 08012345678');
                error.statusCode = 400;
                throw error;
            }
        }

        // 3. Validate and default role
        const allowedRoles = ['CUSTOMER', 'ORGANIZER'];
        const userRole = role && allowedRoles.includes(role) ? role : 'CUSTOMER';

        // 4. Sanitize inputs
        const sanitizedEmail = email.toLowerCase().trim();
        const sanitizedFirstName = firstName.trim();
        const sanitizedLastName = lastName.trim();
        const sanitizedPhone = phoneNumber?.trim() || null;

        // 5. Check existing user
        const existingUser = await prisma.user.findUnique({
            where: { email: sanitizedEmail },
            select: { id: true }
        });

        if (existingUser) {
            const error = new Error('User with this email already exists');
            error.statusCode = 409;
            throw error;
        }

        // 6. Hash password
        const passwordHash = await bcrypt.hash(password, 12);

        // 7. Create user (and organizer profile if needed)
        const newUser = await prisma.$transaction(async (tx) => {
            const user = await tx.user.create({
                data: {
                    firstName: sanitizedFirstName,
                    lastName: sanitizedLastName,
                    email: sanitizedEmail,
                    passwordHash,
                    phoneNumber: sanitizedPhone,
                    // profileImageUrl left null - can be updated later
                    role: userRole,
                    status: 'ACTIVE',
                    emailVerified: true,
                },
                select: {
                    id: true,
                    email: true,
                    firstName: true,
                    lastName: true,
                    phoneNumber: true,
                    profileImageUrl: true,
                    role: true,
                    createdAt: true,
                }
            });

            // Create organizer profile if needed
            if (userRole === 'ORGANIZER') {
                await tx.organizerProfile.create({
                    data: {
                        userId: user.id,
                        isVerified: false,
                    }
                });
            }

            return user;
        });

        // 8. Generate JWT
        const token = jwt.sign(
            { userId: newUser.id, role: newUser.role },
            JWT_SECRET,
            { expiresIn: JWT_EXPIRES_IN }
        );

        // 9. Response
        res.status(201).json({
            success: true,
            message: 'Account created successfully',
            data: {
                token,
                user: newUser,
            },
        });
    } catch (error) {
        next(error);
    }
};

export const signIn = async (req, res, next) => {
    try {
        const { email, password } = req.body;

        // 1. Validate
        if (!email || !password) {
            const error = new Error('Email and password are required');
            error.statusCode = 400;
            throw error;
        }

        // 2. Sanitize
        const sanitizedEmail = email.toLowerCase().trim();

        // 3. Find user (single query with only needed fields)
        const user = await prisma.user.findUnique({
            where: { email: sanitizedEmail },
            select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                role: true,
                status: true,
                passwordHash: true,
                deletedAt: true,
            }
        });

        // 4. Verify user and password (generic error for security)
        if (!user || !user.passwordHash || user.deletedAt) {
            const error = new Error('Invalid email or password');
            error.statusCode = 401;
            throw error;
        }

        const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

        if (!isPasswordValid) {
            const error = new Error('Invalid email or password');
            error.statusCode = 401;
            throw error;
        }

        // 5. Check account status
        if (user.status === 'SUSPENDED') {
            const error = new Error('Account suspended. Contact support.');
            error.statusCode = 403;
            throw error;
        }

        // 6. Update last login (non-blocking for performance)
        prisma.user.update({
            where: { id: user.id },
            data: { lastLoginAt: new Date() }
        }).catch(err => console.error('Failed to update lastLoginAt:', err));
        // Don't await - let it run in background

        // 7. Generate JWT
        const token = jwt.sign(
            { userId: user.id, role: user.role },
            JWT_SECRET,
            { expiresIn: JWT_EXPIRES_IN }
        );

        // 8. Response (exclude passwordHash)
        res.status(200).json({
            success: true,
            message: 'Login successful',
            data: {
                token,
                user: {
                    id: user.id,
                    email: user.email,
                    firstName: user.firstName,
                    lastName: user.lastName,
                    role: user.role,
                },
            },
        });
    } catch (error) {
        next(error);
    }
};

export const signOut = (req, res, next) => {
  // This is a placeholder. Depending on the auth strategy,
  // you might want to implement token invalidation on the server-side.
  res.status(200).json({
    success: true,
    message: 'User Logged Out Successfully',
  });
};