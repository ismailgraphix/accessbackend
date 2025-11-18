import { config } from 'dotenv';


config( { path: `.env.${process.env.NODE_ENV || 'development'}.local` });

export const { PORT,
    NODE_ENV,
    DATABASE_URL,
    JWT_SECRET ,
    JWT_EXPIRES_IN ,
    ARCJET_ENV ,
    QSTASH_TOKEN,
    QSTASH_URL,
    CLOUDINARY_CLOUD_NAME,
    CLOUDINARY_API_KEY,
    CLOUDINARY_API_SECRET,

    ARCJET_KEY  } = process.env;