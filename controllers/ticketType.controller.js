// controllers/ticketType.controller.js
import prisma from '../prisma/client.js';

// Add ticket type to event
export const addTicketType = async (req, res, next) => {
    try {
        const { eventId } = req.params;
        const userId = req.user.id;
        const userRole = req.user.role;

        const {
            name,
            description,
            price,
            currency,
            quantityTotal,
            saleStartDate,
            saleEndDate,
            minPerOrder,
            maxPerOrder,
        } = req.body;

        // 1. Validate required fields
        if (!name || price === undefined || !quantityTotal) {
            const error = new Error('Name, price, and quantity are required');
            error.statusCode = 400;
            throw error;
        }

        // 2. Get event and check permissions
        const event = await prisma.event.findUnique({
            where: { id: eventId },
            select: {
                organizerId: true,
                startDate: true,
                maxTicketsPerOrder: true,
            },
        });

        if (!event) {
            const error = new Error('Event not found');
            error.statusCode = 404;
            throw error;
        }

        if (event.organizerId !== userId && userRole !== 'ADMIN') {
            const error = new Error('You do not have permission to add ticket types to this event');
            error.statusCode = 403;
            throw error;
        }

        // 3. Validate data
        if (quantityTotal <= 0) {
            const error = new Error('Quantity must be greater than 0');
            error.statusCode = 400;
            throw error;
        }

        if (price < 0) {
            const error = new Error('Price cannot be negative');
            error.statusCode = 400;
            throw error;
        }

        // 4. Get current ticket types count for sort order
        const ticketCount = await prisma.ticketType.count({
            where: { eventId },
        });

        // 5. Create ticket type
        const ticketType = await prisma.ticketType.create({
            data: {
                eventId,
                name: name.trim(),
                description: description?.trim() || null,
                price,
                currency: currency || 'NGN',
                quantityTotal,
                quantitySold: 0,
                saleStartDate: saleStartDate ? new Date(saleStartDate) : null,
                saleEndDate: saleEndDate ? new Date(saleEndDate) : new Date(event.startDate),
                minPerOrder: minPerOrder || 1,
                maxPerOrder: maxPerOrder || event.maxTicketsPerOrder,
                sortOrder: ticketCount,
                isActive: true,
            },
        });

        res.status(201).json({
            success: true,
            message: 'Ticket type added successfully',
            data: { ticketType },
        });
    } catch (error) {
        next(error);
    }
};

// Update ticket type
export const updateTicketType = async (req, res, next) => {
    try {
        const { eventId, ticketTypeId } = req.params;
        const userId = req.user.id;
        const userRole = req.user.role;

        const {
            name,
            description,
            price,
            quantityTotal,
            saleStartDate,
            saleEndDate,
            minPerOrder,
            maxPerOrder,
            isActive,
        } = req.body;

        // 1. Get ticket type and event
        const ticketType = await prisma.ticketType.findUnique({
            where: { id: ticketTypeId },
            include: {
                event: {
                    select: {
                        organizerId: true,
                    },
                },
            },
        });

        if (!ticketType || ticketType.eventId !== eventId) {
            const error = new Error('Ticket type not found');
            error.statusCode = 404;
            throw error;
        }

        // 2. Check permissions
        if (ticketType.event.organizerId !== userId && userRole !== 'ADMIN') {
            const error = new Error('You do not have permission to update this ticket type');
            error.statusCode = 403;
            throw error;
        }

        // 3. Validate quantity (can't reduce below already sold)
        if (quantityTotal && quantityTotal < ticketType.quantitySold) {
            const error = new Error(
                `Cannot reduce quantity below already sold tickets (${ticketType.quantitySold})`
            );
            error.statusCode = 400;
            throw error;
        }

        // 4. Update ticket type
        const updatedTicketType = await prisma.ticketType.update({
            where: { id: ticketTypeId },
            data: {
                ...(name && { name: name.trim() }),
                ...(description !== undefined && { description: description?.trim() || null }),
                ...(price !== undefined && { price }),
                ...(quantityTotal && { quantityTotal }),
                ...(saleStartDate !== undefined && {
                    saleStartDate: saleStartDate ? new Date(saleStartDate) : null,
                }),
                ...(saleEndDate !== undefined && {
                    saleEndDate: saleEndDate ? new Date(saleEndDate) : null,
                }),
                ...(minPerOrder && { minPerOrder }),
                ...(maxPerOrder && { maxPerOrder }),
                ...(isActive !== undefined && { isActive }),
            },
        });

        res.status(200).json({
            success: true,
            message: 'Ticket type updated successfully',
            data: { ticketType: updatedTicketType },
        });
    } catch (error) {
        next(error);
    }
};

// Delete ticket type
export const deleteTicketType = async (req, res, next) => {
    try {
        const { eventId, ticketTypeId } = req.params;
        const userId = req.user.id;
        const userRole = req.user.role;

        // 1. Get ticket type and event
        const ticketType = await prisma.ticketType.findUnique({
            where: { id: ticketTypeId },
            include: {
                event: {
                    select: {
                        organizerId: true,
                    },
                },
            },
        });

        if (!ticketType || ticketType.eventId !== eventId) {
            const error = new Error('Ticket type not found');
            error.statusCode = 404;
            throw error;
        }

        // 2. Check permissions
        if (ticketType.event.organizerId !== userId && userRole !== 'ADMIN') {
            const error = new Error('You do not have permission to delete this ticket type');
            error.statusCode = 403;
            throw error;
        }

        // 3. Check if any tickets have been sold
        if (ticketType.quantitySold > 0) {
            const error = new Error('Cannot delete ticket type with sold tickets');
            error.statusCode = 400;
            throw error;
        }

        // 4. Delete ticket type
        await prisma.ticketType.delete({
            where: { id: ticketTypeId },
        });

        res.status(200).json({
            success: true,
            message: 'Ticket type deleted successfully',
        });
    } catch (error) {
        next(error);
    }
};