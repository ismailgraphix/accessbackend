import express from 'express';
import cors from 'cors';
import {PORT} from './config/env.js';
import authRouter  from "./routes/auth.routes.js";
import errorMiddleware from "./middlewares/error.middleware.js";
import cookieParser from "cookie-parser";
import uploadRoutes from "./routes/upload.routes.js";
import userProfileRoutes from "./routes/userProfile.Routes.js";
import organizerProfileRoutes from "./routes/organizerProfile.routes.js";

const app = express();

// Add this before your routes
app.use(cors({
    origin: 'http://localhost:3000', // The origin of your Next.js app
    credentials: true, // This allows cookies to be sent
}));

app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());


app.use('/api/v1/auth', authRouter);
app.use('/api/v1/upload', uploadRoutes);
app.use('/api/v1/profile', userProfileRoutes);
app.use('/api/v1/organizer/profile', organizerProfileRoutes);

app.use(errorMiddleware);

app.get('/', (req, res)=> {
    res.send( 'Welcome to my world!');
});

app.listen(PORT, async ()=>{
    console.log(`App listening on port ${PORT}`);
});


export default app;
