import { Router } from 'express';
import { authenticate } from '@/middlewares/authenticate';
import { authLimiter, emailLimiter } from '@/middlewares/rateLimiters';
import { validate } from '@/middlewares/validate';
import { authController } from './auth.controller';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  sessionIdParams,
  tokenSchema,
} from './auth.schemas';

export const authRouter = Router();

authRouter.get('/csrf', authController.csrf);
authRouter.post(
  '/register',
  authLimiter,
  validate({ body: registerSchema }),
  authController.register,
);
authRouter.post('/login', authLimiter, validate({ body: loginSchema }), authController.login);
authRouter.post('/refresh', authController.refresh);
authRouter.post('/logout', authController.logout);
authRouter.post(
  '/verify-email',
  authLimiter,
  validate({ body: tokenSchema }),
  authController.verifyEmail,
);
authRouter.post(
  '/forgot-password',
  emailLimiter,
  validate({ body: forgotPasswordSchema }),
  authController.forgotPassword,
);
authRouter.post(
  '/reset-password',
  authLimiter,
  validate({ body: resetPasswordSchema }),
  authController.resetPassword,
);

authRouter.get('/me', authenticate, authController.me);
authRouter.post(
  '/resend-verification',
  authenticate,
  emailLimiter,
  authController.resendVerification,
);
authRouter.post(
  '/change-password',
  authenticate,
  authLimiter,
  validate({ body: changePasswordSchema }),
  authController.changePassword,
);
authRouter.get('/sessions', authenticate, authController.listSessions);
authRouter.post('/sessions/revoke-others', authenticate, authController.revokeOtherSessions);
authRouter.delete(
  '/sessions/:sessionId',
  authenticate,
  validate({ params: sessionIdParams }),
  authController.revokeSession,
);
