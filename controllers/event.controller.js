
import prisma from '../prisma/client.js';
import cloudinary from '../config/cloudinary.js';
import slugify from 'slugify';

// Helper function to upload to Cloudinary
const uploadToCloudinary = (fileBuffer, folder = 'event-banners') => {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            {
                folder,
                resource_type: 'image',
                transformation: [
                    { width: 1920, height: 1080, crop: 'fill' },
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

// Helper function to generate unique slug
const generateUniqueSlug = async (title) => {
    let slug = slugify(title, { lower: true, strict: true });
    let uniqueSlug = slug;
    let counter = 1;

    // Check if slug exists and append number if it does
    while (await prisma.event.findUnique({ where: { slug: uniqueSlug } })) {
        uniqueSlug = `${slug}-${counter}`;
        counter++;
    }

    return uniqueSlug;
};

// Create event
export const createEvent = async (req, res, next) => {
    try {
        const organizerId = req.user.id;
        const {
            title,
            description,
            categoryId,
            startDate,
            endDate,
            timezone,
            isOnline,
            venueName,
            venueAddress,
            city,
            state,
            country,
            virtualLink,
            maxTicketsPerOrder,
            allowGuestCheckout,
            status, // 'DRAFT' or 'PUBLISHED'
            ticketTypes, // Array of ticket types
        } = req.body;

        // 1. Validate required fields
        if (!title || !description || !startDate || !endDate) {
            const error = new Error('Title, description, start date, and end date are required');
            error.statusCode = 400;
            throw error;
        }

        // 2. Validate dates
        const start = new Date(startDate);
        const end = new Date(endDate);
        const now = new Date();

        if (start < now) {
            const error = new Error('Event start date must be in the future');
            error.statusCode = 400;
            throw error;
        }

        if (end <= start) {
            const error = new Error('Event end date must be after start date');
            error.statusCode = 400;
            throw error;
        }

        // 3. Validate location
        if (!isOnline && (!venueName || !venueAddress || !city || !state || !country)) {
            const error = new Error('Physical events require venue name, address, city, state, and country');
            error.statusCode = 400;
            throw error;
        }

        if (isOnline && !virtualLink) {
            const error = new Error('Virtual events require a virtual link');
            error.statusCode = 400;
            throw error;
        }

        // 4. Validate category (if provided)
        if (categoryId) {
            const category = await prisma.category.findUnique({
                where: { id: categoryId },
            });
            if (!category) {
                const error = new Error('Invalid category');
                error.statusCode = 400;
                throw error;
            }
        }

        // 5. Validate ticket types
        if (!ticketTypes || ticketTypes.length === 0) {
            const error = new Error('At least one ticket type is required');
            error.statusCode = 400;
            throw error;
        }

        // Validate each ticket type
        for (const ticket of ticketTypes) {
            if (!ticket.name || ticket.price === undefined || !ticket.quantityTotal) {
                const error = new Error('Each ticket type must have name, price, and quantity');
                error.statusCode = 400;
                throw error;
            }

            if (ticket.quantityTotal <= 0) {
                const error = new Error('Ticket quantity must be greater than 0');
                error.statusCode = 400;
                throw error;
            }

            if (ticket.price < 0) {
                const error = new Error('Ticket price cannot be negative');
                error.statusCode = 400;
                throw error;
            }
        }

        // 6. Upload banner image (if provided)
        let bannerImageUrl = null;
        if (req.file) {
            const result = await uploadToCloudinary(req.file.buffer, 'event-banners');
            bannerImageUrl = result.secure_url;
        }

        // 7. Generate unique slug
        const slug = await generateUniqueSlug(title);

        // 8. Determine event status
        const eventStatus = status === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT';
        const publishedAt = eventStatus === 'PUBLISHED' ? new Date() : null;

        // 9. Create event with ticket types in transaction
        const event = await prisma.$transaction(async (tx) => {
            // Create event
            const newEvent = await tx.event.create({
                data: {
                    organizerId,
                    categoryId: categoryId || null,
                    title: title.trim(),
                    slug,
                    description: description.trim(),
                    startDate: new Date(startDate),
                    endDate: new Date(endDate),
                    timezone: timezone || 'UTC',
                    isOnline: Boolean(isOnline),
                    venueName: venueName?.trim() || null,
                    venueAddress: venueAddress?.trim() || null,
                    city: city?.trim() || null,
                    state: state?.trim() || null,
                    country: country?.trim() || null,
                    virtualLink: virtualLink?.trim() || null,
                    bannerImageUrl,
                    status: eventStatus,
                    publishedAt,
                    maxTicketsPerOrder: maxTicketsPerOrder || 10,
                    allowGuestCheckout: allowGuestCheckout !== false,
                },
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
                },
            });

            // Create ticket types
            const createdTicketTypes = await Promise.all(
                ticketTypes.map((ticket, index) =>
                    tx.ticketType.create({
                        data: {
                            eventId: newEvent.id,
                            name: ticket.name.trim(),
                            description: ticket.description?.trim() || null,
                            price: ticket.price,
                            currency: ticket.currency || 'NGN',
                            quantityTotal: ticket.quantityTotal,
                            quantitySold: 0,
                            saleStartDate: ticket.saleStartDate ? new Date(ticket.saleStartDate) : null,
                            saleEndDate: ticket.saleEndDate ? new Date(ticket.saleEndDate) : new Date(startDate),
                            minPerOrder: ticket.minPerOrder || 1,
                            maxPerOrder: ticket.maxPerOrder || maxTicketsPerOrder || 10,
                            sortOrder: index,
                            isActive: true,
                        },
                    })
                )
            );

            return { ...newEvent, ticketTypes: createdTicketTypes };
        });

        res.status(201).json({
            success: true,
            message: eventStatus === 'PUBLISHED' ? 'Event published successfully' : 'Event saved as draft',
            data: { event },
        });
    } catch (error) {
        next(error);
    }
};

// Get organizer's events
export const getMyEvents = async (req, res, next) => {
    try {
        const organizerId = req.user.id;
        const { status, page = 1, limit = 20 } = req.query;

        const skip = (parseInt(page) - 1) * parseInt(limit);

        // Build where clause
        const where = {
            organizerId,
            deletedAt: null,
            ...(status && { status }),
        };

        // Get events with pagination
        const [events, total] = await Promise.all([
            prisma.event.findMany({
                where,
                include: {
                    category: true,
                    ticketTypes: {
                        select: {
                            id: true,
                            name: true,
                            price: true,
                            quantityTotal: true,
                            quantitySold: true,
                        },
                    },
                    _count: {
                        select: {
                            orders: true,
                        },
                    },
                },
                orderBy: { createdAt: 'desc' },
                skip,
                take: parseInt(limit),
            }),
            prisma.event.count({ where }),
        ]);

        // Calculate stats for each event
        const eventsWithStats = events.map((event) => {
            const totalTickets = event.ticketTypes.reduce((sum, tt) => sum + tt.quantityTotal, 0);
            const soldTickets = event.ticketTypes.reduce((sum, tt) => sum + tt.quantitySold, 0);
            const revenue = event.ticketTypes.reduce(
                (sum, tt) => sum + parseFloat(tt.price) * tt.quantitySold,
                0
            );

            return {
                ...event,
                stats: {
                    totalTickets,
                    soldTickets,
                    availableTickets: totalTickets - soldTickets,
                    revenue: revenue.toFixed(2),
                    totalOrders: event._count.orders,
                },
            };
        });

        res.status(200).json({
            success: true,
            data: {
                events: eventsWithStats,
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

// Get single event (organizer view)
export const getEventById = async (req, res, next) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const userRole = req.user.role;

        const event = await prisma.event.findUnique({
            where: { id },
            include: {
                category: true,
                organizer: {
                    select: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        email: true,
                        phoneNumber: true,
                    },
                },
                ticketTypes: {
                    orderBy: { sortOrder: 'asc' },
                },
                _count: {
                    select: {
                        orders: true,
                        tickets: true,
                    },
                },
            },
        });

        if (!event) {
            const error = new Error('Event not found');
            error.statusCode = 404;
            throw error;
        }

        // Check permissions - only owner or admin can view drafts
        if (event.status === 'DRAFT' && event.organizerId !== userId && userRole !== 'ADMIN') {
            const error = new Error('Event not found');
            error.statusCode = 404;
            throw error;
        }

        // Calculate stats
        const totalTickets = event.ticketTypes.reduce((sum, tt) => sum + tt.quantityTotal, 0);
        const soldTickets = event.ticketTypes.reduce((sum, tt) => sum + tt.quantitySold, 0);
        const revenue = event.ticketTypes.reduce(
            (sum, tt) => sum + parseFloat(tt.price) * tt.quantitySold,
            0
        );

        res.status(200).json({
            success: true,
            data: {
                event: {
                    ...event,
                    stats: {
                        totalTickets,
                        soldTickets,
                        availableTickets: totalTickets - soldTickets,
                        revenue: revenue.toFixed(2),
                        totalOrders: event._count.orders,
                        totalTicketsGenerated: event._count.tickets,
                    },
                },
            },
        });
    } catch (error) {
        next(error);
    }
};

// Update event
export const updateEvent = async (req, res, next) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const userRole = req.user.role;

        const {
            title,
            description,
            categoryId,
            startDate,
            endDate,
            timezone,
            isOnline,
            venueName,
            venueAddress,
            city,
            state,
            country,
            virtualLink,
            maxTicketsPerOrder,
            allowGuestCheckout,
            status,
        } = req.body;

        // 1. Get existing event
        const existingEvent = await prisma.event.findUnique({
            where: { id },
            include: {
                ticketTypes: true,
            },
        });

        if (!existingEvent) {
            const error = new Error('Event not found');
            error.statusCode = 404;
            throw error;
        }

        // 2. Check permissions
        if (existingEvent.organizerId !== userId && userRole !== 'ADMIN') {
            const error = new Error('You do not have permission to update this event');
            error.statusCode = 403;
            throw error;
        }

        // 3. Validate dates if provided
        if (startDate || endDate) {
            const start = new Date(startDate || existingEvent.startDate);
            const end = new Date(endDate || existingEvent.endDate);
            const now = new Date();

            if (start < now) {
                const error = new Error('Event start date must be in the future');
                error.statusCode = 400;
                throw error;
            }

            if (end <= start) {
                const error = new Error('Event end date must be after start date');
                error.statusCode = 400;
                throw error;
            }
        }

        // 4. Upload new banner image if provided
        let bannerImageUrl = existingEvent.bannerImageUrl;
        if (req.file) {
            // Delete old image from Cloudinary
            if (existingEvent.bannerImageUrl) {
                try {
                    const urlParts = existingEvent.bannerImageUrl.split('/');
                    const publicIdWithExt = urlParts[urlParts.length - 1];
                    const publicId = publicIdWithExt.split('.')[0];
                    const folder = urlParts[urlParts.length - 2];
                    await cloudinary.uploader.destroy(`${folder}/${publicId}`);
                } catch (err) {
                    console.error('Failed to delete old banner:', err);
                }
            }

            const result = await uploadToCloudinary(req.file.buffer, 'event-banners');
            bannerImageUrl = result.secure_url;
        }

        // 5. Generate new slug if title changed
        let slug = existingEvent.slug;
        if (title && title !== existingEvent.title) {
            slug = await generateUniqueSlug(title);
        }

        // 6. Update event
        const updatedEvent = await prisma.event.update({
            where: { id },
            data: {
                ...(title && { title: title.trim() }),
                ...(title && { slug }),
                ...(description && { description: description.trim() }),
                ...(categoryId !== undefined && { categoryId: categoryId || null }),
                ...(startDate && { startDate: new Date(startDate) }),
                ...(endDate && { endDate: new Date(endDate) }),
                ...(timezone && { timezone }),
                ...(isOnline !== undefined && { isOnline: Boolean(isOnline) }),
                ...(venueName !== undefined && { venueName: venueName?.trim() || null }),
                ...(venueAddress !== undefined && { venueAddress: venueAddress?.trim() || null }),
                ...(city !== undefined && { city: city?.trim() || null }),
                ...(state !== undefined && { state: state?.trim() || null }),
                ...(country !== undefined && { country: country?.trim() || null }),
                ...(virtualLink !== undefined && { virtualLink: virtualLink?.trim() || null }),
                ...(bannerImageUrl && { bannerImageUrl }),
                ...(maxTicketsPerOrder && { maxTicketsPerOrder }),
                ...(allowGuestCheckout !== undefined && { allowGuestCheckout }),
                ...(status && {
                    status,
                    ...(status === 'PUBLISHED' &&
                        existingEvent.status === 'DRAFT' && { publishedAt: new Date() }),
                }),
            },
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
                    orderBy: { sortOrder: 'asc' },
                },
            },
        });

        res.status(200).json({
            success: true,
            message: 'Event updated successfully',
            data: { event: updatedEvent },
        });
    } catch (error) {
        next(error);
    }
};

// Delete event
export const deleteEvent = async (req, res, next) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const userRole = req.user.role;

        // 1. Get event
        const event = await prisma.event.findUnique({
            where: { id },
            include: {
                ticketTypes: {
                    select: {
                        quantitySold: true,
                    },
                },
            },
        });

        if (!event) {
            const error = new Error('Event not found');
            error.statusCode = 404;
            throw error;
        }

        // 2. Check permissions
        if (event.organizerId !== userId && userRole !== 'ADMIN') {
            const error = new Error('You do not have permission to delete this event');
            error.statusCode = 403;
            throw error;
        }

        // 3. Check if any tickets have been sold
        const totalSold = event.ticketTypes.reduce((sum, tt) => sum + tt.quantitySold, 0);

        if (totalSold > 0) {
            const error = new Error('Cannot delete event with sold tickets');
            error.statusCode = 400;
            throw error;
        }

        // 4. Delete event (cascade will delete ticket types)
        await prisma.event.delete({
            where: { id },
        });

        // 5. Delete banner image from Cloudinary
        if (event.bannerImageUrl) {
            try {
                const urlParts = event.bannerImageUrl.split('/');
                const publicIdWithExt = urlParts[urlParts.length - 1];
                const publicId = publicIdWithExt.split('.')[0];
                const folder = urlParts[urlParts.length - 2];
                await cloudinary.uploader.destroy(`${folder}/${publicId}`);
            } catch (err) {
                console.error('Failed to delete banner from Cloudinary:', err);
            }
        }

        res.status(200).json({
            success: true,
            message: 'Event deleted successfully',
        });
    } catch (error) {
        next(error);
    }
};

// Get event orders (for organizer)
export const getEventOrders = async (req, res, next) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const userRole = req.user.role;
        const { status, page = 1, limit = 50 } = req.query;

        // 1. Get event and check permissions
        const event = await prisma.event.findUnique({
            where: { id },
            select: { organizerId: true },
        });

        if (!event) {
            const error = new Error('Event not found');
            error.statusCode = 404;
            throw error;
        }

        if (event.organizerId !== userId && userRole !== 'ADMIN') {
            const error = new Error('You do not have permission to view these orders');
            error.statusCode = 403;
            throw error;
        }

        const skip = (parseInt(page) - 1) * parseInt(limit);

        // 2. Build where clause
        const where = {
            eventId: id,
            ...(status && { status }),
        };

        // 3. Get orders
        const [orders, total] = await Promise.all([
            prisma.order.findMany({
                where,
                include: {
                    orderItems: {
                        include: {
                            ticketType: {
                                select: {
                                    name: true,
                                },
                            },
                        },
                    },
                    user: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            email: true,
                        },
                    },
                    payments: {
                        select: {
                            status: true,
                            paymentMethod: true,
                            amount: true,
                        },
                    },
                },
                orderBy: { createdAt: 'desc' },
                skip,
                take: parseInt(limit),
            }),
            prisma.order.count({ where }),
        ]);

        res.status(200).json({
            success: true,
            data: {
                orders,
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