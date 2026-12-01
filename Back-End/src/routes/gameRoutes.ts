import { Router } from "express";
import { createGame, getGameByCode, checkGameExists } from "../controllers/gameController";

const router = Router();

router.post("/create", createGame);
router.get("/:code/check", checkGameExists);
router.get("/:code", getGameByCode);

export default router;
