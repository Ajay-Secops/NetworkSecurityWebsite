import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import openaiRouter from "./openai";
import devicesRouter from "./devices";
import automationRouter from "./automation";
import usersRouter from "./users";
import adminRouter from "./admin";
import workflowsRouter from "./workflows";
import ddiRouter from "./ddi";
import analyticsRouter from "./analytics";
import logForwardingRouter from "./logForwarding";
import reportsRouter from "./reports";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(openaiRouter);
router.use(devicesRouter);
router.use(automationRouter);
router.use(usersRouter);
router.use(adminRouter);
router.use(workflowsRouter);
router.use(ddiRouter);
router.use(analyticsRouter);
router.use(logForwardingRouter);
router.use(reportsRouter);

export default router;
