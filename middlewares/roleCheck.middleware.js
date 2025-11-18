export const isOrganizer = (req, res, next) => {
    try {
        if (req.user.role !== 'ORGANIZER') {
            const error = new Error('Access denied. Organizers only.');
            error.statusCode = 403;
            throw error;
        }
        next();
    } catch (error) {
        next(error);
    }
};

export const isAdmin = (req, res, next) => {
    try {
        if (req.user.role !== 'ADMIN') {
            const error = new Error('Access denied. Admins only.');
            error.statusCode = 403;
            throw error;
        }
        next();
    } catch (error) {
        next(error);
    }
};

export const isOrganizerOrAdmin = (req, res, next) => {
    try {
        if (req.user.role !== 'ORGANIZER' && req.user.role !== 'ADMIN') {
            const error = new Error('Access denied. Organizers or Admins only.');
            error.statusCode = 403;
            throw error;
        }
        next();
    } catch (error) {
        next(error);
    }
};