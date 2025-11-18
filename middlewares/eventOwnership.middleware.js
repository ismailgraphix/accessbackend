
import prisma from '../prisma/client.js';

export const checkEventOwnership = async (req, res, next) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const userRole = req.user.role;

        // Admin can access any event
        if (userRole === 'ADMIN') {
            return next();
        }

        const event = await prisma.event.findUnique({
            where: { id },
            select: { organizerId: true },
        });

        if (!event) {
            const error = new Error('Event not found');
            error.statusCode = 404;
            throw error;
        }

        if (event.organizerId !== userId) {
            const error = new Error('You do not have permission to access this event');
            error.statusCode = 403;
            throw error;
        }

        next();
    } catch (error) {
        next(error);
    }
};