import { Router } from 'express';
import {signIn, signOut, signUp} from "../controllers/auth.controller.js";

const authRouter = new Router();

authRouter.use('/sign-up', signUp)
authRouter.use('/sign-in', signIn)
authRouter.use('/sign-out',signOut)

export default authRouter;