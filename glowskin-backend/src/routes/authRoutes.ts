import { Router } from "express";
import rateLimit from "express-rate-limit";
import { login } from "../controllers/authController";

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { error: "Demasiados intentos. Espera 15 minutos e inténtalo de nuevo." },
});

router.post("/login", loginLimiter, login);

export default router;
