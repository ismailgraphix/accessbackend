// controllers/publicEvent.controller.js
import prisma from '../prisma/client.js';

// Get all published events (public)
export const getPublishedEvents = async (req, res, next) => {
    try {
        const {
            categoryId,
            city,
            search,
            startDate,
            endDate,
            isFeatured,
            page = 1,
            limit = 20,
        } = req.query;

        const skip = (parseInt(page) - 1) * parseInt(limit);

        // Build where clause
        const where = {
            status: 'PUBLISHED',
            deletedAt: null,
            startDate: {
                gte: new Date(), // Only future events
            },
            ...(categoryId && { categoryId }),
            ...(city && { city: { contains: city, mode: 'insensitive' } }),
            ...(search && {
                OR: [
                    { title: { contains: search, mode: 'insensitive' } },
                    { description: { contains: search, mode: 'insensitive' } },
                ],
            }),
            ...(startDate && { startDate: { gte: new Date(startDate) } }),
            ...(endDate && { startDate: { lte: new Date(endDate) } }),
            ...(isFeatured === 'true' && { isFeatured: true }),
        };

        // Get events with pagination
        const [events, total] = await Promise.all([
            prisma.event.findMany({
                where,
                include: {
                    category: {
                        select: {
                            id: true,
                            name: true,
                            slug: true,
                        },
                    },
                    organizer: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                        },
                    },
                    ticketTypes: {
                        where: { isActive: true },
                        select: {
                            id: true,
                            name: true,
                            price: true,
                            quantityTotal: true,
                            quantitySold: true,
                        },
                        orderBy: { price: 'asc' },
                    },
                },
                orderBy: [{ isFeatured: 'desc' }, { startDate: 'asc' }],
                skip,
                take: parseInt(limit),
            }),
            prisma.event.count({ where }),
        ]);

        // Add availability info
        const eventsWithAvailability = events.map((event) => {
            const totalTickets = event.ticketTypes.reduce((sum, tt) => sum + tt.quantityTotal, 0);
            const soldTickets = event.ticketTypes.reduce((sum, tt) => sum + tt.quantitySold, 0);
            const lowestPrice = event.ticketTypes.length > 0 ? event.ticketTypes[0].price : 0;

            return {
                ...event,
                availability: {
                    totalTickets,
                    availableTickets: totalTickets - soldTickets,
                    soldOut: soldTickets >= totalTickets,
                },
                lowestPrice,
            };
        });

        res.status(200).json({
            success: true,
            data: {
                events: eventsWithAvailability,
                pagination: {
                    page: parseInt(page),
                    limit: parseInt(limit),
                    total,
                    pages: Math.ceil(total / parseInt(limit)),
                },
            },
        });
    } catch (error) {
        next(error);
    }
};

// Get single event by slug (public)
export const getEventBySlug = async (req, res, next) => {
    try {
        const { slug } = req.params;

        const event = await prisma.event.findUnique({
            where: { slug },
            include: {
                category: true,
                organizer: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        email: true,
                    },
                },
                ticketTypes: {
                    where: { isActive: true },
                    orderBy: { sortOrder: 'asc' },
                },
            },
        });

        if (!event) {
            const error = new Error('Event not found');
            error.statusCode = 404;
            throw error;
        }

        // Only published events are public
        if (event.status !== 'PUBLISHED') {
            const error = new Error('Event not found');
            error.statusCode = 404;
            throw error;
        }

        // Calculate availability for each ticket type
        const ticketTypesWithAvailability = event.ticketTypes.map((tt) => ({
            ...tt,
            availableQuantity: tt.quantityTotal - tt.quantitySold,
            soldOut: tt.quantitySold >= tt.quantityTotal,
            // Check if sales are active
            salesActive:
                (!tt.saleStartDate || new Date(tt.saleStartDate) <= new Date()) &&
                (!tt.saleEndDate || new Date(tt.saleEndDate) >= new Date()),
        }));

        res.status(200).json({
            success: true,
            data: {
                event: {
                    ...event,
                    ticketTypes: ticketTypesWithAvailability,
                },
            },
        });
    } catch (error) {
        next(error);
    }
};

// Get all categories
export const getCategories = async (req, res, next) => {
    try {
        const categories = await prisma.category.findMany({
            where: { isActive: true },
            orderBy: { name: 'asc' },
        });

        res.status(200).json({
            success: true,
            data: { categories },
        });
    } catch (error) {
        next(error);
    }
};